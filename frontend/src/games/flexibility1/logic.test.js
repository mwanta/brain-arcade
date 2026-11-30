import { describe, expect, it } from '@jest/globals';
import { judgeResponse, makeAttempt, makeTrials, prepareLevels, readRules } from './logic.js';

const level = {
  level_id: 27,
  game_id: 5,
  level_number: 1,
  settings: {
    trial_count: 12,
    time_limit: 4000,
    max_errors: 3,
    switch_probability: 0.2,
    conflict_ratio: 0.3,
  },
};
const startedAt = '2026-11-22T20:00:00.123Z';
const ok = { correct: true, timedOut: false, durationMs: 400 };
const bad = { correct: false, timedOut: false, durationMs: 500 };

describe('Flexibility rules', () => {
  it('reads the level settings', () => {
    expect(readRules(level)).toEqual({
      trialCount: 12,
      timeLimit: 4000,
      maxErrors: 3,
      switchProbability: 0.2,
      conflictRatio: 0.3,
    });
  });

  it.each([
    { trial_count: 1 },
    { time_limit: 0 },
    { time_limit: '4000' },
    { max_errors: -1 },
    { max_errors: 12 },
    { switch_probability: 1.5 },
    { conflict_ratio: -0.1 },
    { conflict_ratio: undefined },
  ])('rejects unusable settings %p', (settings) => {
    expect(() => readRules({ ...level, settings: { ...level.settings, ...settings } })).toThrow(
      'invalid settings'
    );
  });

  it('orders levels and checks the game', () => {
    const second = { ...level, level_id: 28, level_number: 2 };
    const game = {
      name: 'Flexibility',
      game_id: 5,
      domain_name: 'cognitive_flexibility',
      levels: [second, level],
    };
    expect(prepareLevels(game).map((l) => l.level_id)).toEqual([27, 28]);
    expect(() => prepareLevels({ ...game, levels: [second] })).toThrow('start at level 1');
    expect(() => prepareLevels({ ...game, levels: [] })).toThrow('no configured levels');
    expect(() => prepareLevels({ ...game, domain_name: 'memory' })).toThrow('cognitive_flexibility');
    expect(() => prepareLevels({ ...game, game_id: 9 })).toThrow('belong to this game');
  });
});

describe('Flexibility trials and scoring', () => {
  const rules = readRules(level);

  it('has an exact conflict count and answers that follow the rule', () => {
    for (let seed = 0; seed < 100; seed++) {
      const trials = makeTrials(rules, seed);
      expect(trials).toHaveLength(12);
      expect(trials.filter((t) => t.conflict)).toHaveLength(4);
      for (const t of trials) {
        expect(t.ink === t.word).toBe(!t.conflict);
        expect(t.answer).toBe(t.rule === 'ink' ? t.ink : t.word);
      }
    }
  });

  it('never switches at probability 0 and always switches at probability 1', () => {
    const never = { ...rules, switchProbability: 0 };
    const always = { ...rules, switchProbability: 1 };
    for (let seed = 0; seed < 50; seed++) {
      expect(new Set(makeTrials(never, seed).map((t) => t.rule)).size).toBe(1);
      const trials = makeTrials(always, seed);
      expect(trials.slice(1).every((t, i) => t.rule !== trials[i].rule)).toBe(true);
    }
  });

  it('is reproducible per seed', () => {
    expect(makeTrials(rules, 7)).toEqual(makeTrials(rules, 7));
    expect(makeTrials(rules, 7)).not.toEqual(makeTrials(rules, 8));
  });

  it('judges an answer with an exclusive deadline', () => {
    const trial = { answer: 2 };
    expect(judgeResponse(trial, 2, 999, 1000).correct).toBe(true);
    expect(judgeResponse(trial, 1, 999, 1000).correct).toBe(false);
    expect(judgeResponse(trial, 2, 1000, 1000)).toEqual({
      correct: false,
      timedOut: true,
      durationMs: 1000,
    });
    expect(judgeResponse(trial, null, 200, 1000).timedOut).toBe(true);
  });

  it('builds the schema-compatible attempt payload at the error boundary', () => {
    const full = [...Array(9).fill(ok), bad, bad, bad];
    expect(makeAttempt(level, full, startedAt)).toEqual({
      level_id: 27,
      started_at: startedAt,
      passed: true,
      duration_ms: 5100,
      error_count: 3,
    });
    expect(makeAttempt(level, [...Array(8).fill(ok), bad, bad, bad, bad], startedAt).passed).toBe(
      false
    );
    expect(makeAttempt(level, [ok], startedAt).passed).toBe(false);
    expect(makeAttempt(level, Array(12).fill(ok), startedAt, true).passed).toBe(false);
  });
});
```[cite: 14]
