import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { judgeResponse, makeAttempt, makeTrials, prepareLevels, readRules } from './logic.js';
import { LAMPS } from './palette.js';

const level = {
  level_id: 601,
  game_id: 6,
  level_number: 1,
  settings: { time_limit: 2000, max_errors: 2, trial_count: 12, light_count: 5, decoy_ratio: 0.5 },
};
const rules = readRules(level);
const startedAt = '2026-11-28T20:00:00.123Z';
const correct = { correct: true, timedOut: false, durationMs: 300 };
const wrong = { correct: false, timedOut: false, durationMs: 450 };

describe('Signal Lights rules', () => {
  it('loads every setting from the catalog', () => {
    expect(rules).toEqual({
      timeLimit: 2000,
      maxErrors: 2,
      trialCount: 12,
      lightCount: 5,
      decoyRatio: 0.5,
    });
  });

  it.each([
    { time_limit: 0 },
    { time_limit: '2000' },
    { trial_count: undefined },
    { trial_count: 2 },
    { max_errors: -1 },
    { max_errors: 12 },
    { light_count: 1 },
    { light_count: 4.5 },
    { decoy_ratio: -0.1 },
    { decoy_ratio: 1.5 },
    { decoy_ratio: undefined },
  ])('rejects unusable catalog settings %p', (settings) => {
    expect(() => readRules({ ...level, settings: { ...level.settings, ...settings } })).toThrow(
      'invalid settings'
    );
  });

  it('orders catalog levels and checks they belong to Signal Lights', () => {
    const second = { ...level, level_id: 602, level_number: 2 };
    const game = {
      name: 'Signal Lights',
      game_id: 6,
      domain_name: 'attention',
      levels: [second, level],
    };
    expect(prepareLevels(game).map((item) => item.level_id)).toEqual([601, 602]);
    expect(() => prepareLevels({ ...game, levels: [second] })).toThrow('start at level 1');
    expect(() => prepareLevels({ ...game, levels: [] })).toThrow('no configured levels');
    expect(() => prepareLevels({ ...game, domain_name: 'memory' })).toThrow('attention');
    expect(() => prepareLevels({ ...game, game_id: 99 })).toThrow('belong to this game');
  });

  it('seeds ten levels that get harder on every setting', () => {
    const seed = readFileSync(
      new URL('../../../../backend/database/seed.sql', import.meta.url),
      'utf8'
    );
    const levelRows = seed.split('INSERT INTO level (')[1].split(';')[0];
    const settingRows = [
      ...seed
        .replace(/--[^\n]*/g, '')
        .split('INSERT INTO level_setting (')[1]
        .split(';')[0]
        .matchAll(/\((\d+),\s*(\d+),\s*([\d.]+)\)/g),
    ];
    expect(seed).toContain("(6, 2, 'Signal Lights'");
    const catalog = [...levelRows.matchAll(/\((\d+),\s*6,\s*(\d+)\)/g)]
      .map(([, id, number]) => {
        const values = Object.fromEntries(
          settingRows.filter((row) => row[1] === id).map((row) => [row[2], Number(row[3])])
        );
        return {
          level_number: Number(number),
          settings: {
            time_limit: values[2],
            max_errors: values[4],
            trial_count: values[5],
            light_count: values[11],
            decoy_ratio: values[12],
          },
        };
      })
      .sort((a, b) => a.level_number - b.level_number);
    expect(catalog.map((row) => row.level_number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const parsed = catalog.map(readRules);
    parsed.slice(1).forEach((current, index) => {
      const previous = parsed[index];
      expect(current.timeLimit).toBeLessThan(previous.timeLimit);
      expect(current.lightCount).toBeGreaterThanOrEqual(previous.lightCount);
      expect(current.decoyRatio).toBeGreaterThan(previous.decoyRatio);
    });
  });
});

describe('Signal Lights rounds', () => {
  it('builds rows with one outlined target and balanced answers across the three lamps', () => {
    for (let seed = 0; seed < 100; seed++) {
      const trials = makeTrials(rules, seed);
      expect(trials).toHaveLength(12);
      for (const lamp of LAMPS) {
        expect(trials.filter((trial) => trial.answer === lamp)).toHaveLength(4);
      }
      for (const trial of trials) {
        expect(trial.lights).toHaveLength(5);
        expect(trial.lights[trial.target]).toBe(trial.answer);
        expect(trial.lights.every((signal) => LAMPS.includes(signal))).toBe(true);
      }
    }
    expect(makeTrials(rules, 123)).toEqual(makeTrials(rules, 123));
    expect(makeTrials(rules, 123)).not.toEqual(makeTrials(rules, 456));
  });

  it('shows a different signal on about decoy_ratio of the other lights', () => {
    const differing = (trial) =>
      trial.lights.filter((signal, i) => i !== trial.target && signal !== trial.answer).length;
    // 4 decoys at 0.5 is exactly 2 every round.
    expect(makeTrials(rules, 7).every((trial) => differing(trial) === 2)).toBe(true);
    // 2 decoys at 0.25 is 0.5: rounded at random to 0 or 1, averaging 0.5.
    const easy = { ...rules, lightCount: 3, decoyRatio: 0.25, trialCount: 1000 };
    const counts = makeTrials(easy, 9).map(differing);
    expect(counts.every((count) => count === 0 || count === 1)).toBe(true);
    expect(counts.reduce((a, b) => a + b, 0) / counts.length).toBeCloseTo(0.5, 1);
    // Both of the other signals turn up as decoys.
    const seen = makeTrials({ ...rules, trialCount: 300 }, 5)
      .filter((trial) => trial.answer === 'slow')
      .flatMap((trial) => trial.lights.filter((signal) => signal !== 'slow'));
    expect(new Set(seen)).toEqual(new Set(['stop', 'go']));
    // No decoys disagree at 0, all of them at 1.
    expect(makeTrials({ ...rules, decoyRatio: 0 }, 3).every((t) => differing(t) === 0)).toBe(true);
    expect(makeTrials({ ...rules, decoyRatio: 1 }, 3).every((t) => differing(t) === 4)).toBe(true);
  });

  it('scores the outlined light only, with an exclusive deadline', () => {
    const trial = { lights: ['go', 'stop', 'go'], target: 1, answer: 'stop' };
    expect(judgeResponse(trial, 'stop', 999, 1000).correct).toBe(true);
    expect(judgeResponse(trial, 'go', 300, 1000).correct).toBe(false);
    expect(judgeResponse(trial, 'slow', 300, 1000).correct).toBe(false);
    const middle = { lights: ['stop', 'slow', 'go'], target: 1, answer: 'slow' };
    expect(judgeResponse(middle, 'slow', 300, 1000).correct).toBe(true);
    expect(judgeResponse(trial, 'stop', 1000, 1000)).toEqual({
      correct: false,
      timedOut: true,
      durationMs: 1000,
    });
    expect(judgeResponse(trial, null, 1200, 1000).durationMs).toBe(1000);
  });

  it('makes the level_attempt payload at the error boundary', () => {
    expect(makeAttempt(level, [...Array(10).fill(correct), wrong, wrong], startedAt)).toEqual({
      level_id: 601,
      started_at: startedAt,
      passed: true,
      duration_ms: 3900,
      error_count: 2,
    });
    expect(
      makeAttempt(level, [...Array(9).fill(correct), wrong, wrong, wrong], startedAt).passed
    ).toBe(false);
    expect(makeAttempt(level, [correct], startedAt).passed).toBe(false);
    expect(makeAttempt(level, Array(12).fill(correct), startedAt, true).passed).toBe(false);
  });
});
