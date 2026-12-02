import { describe, expect, it } from '@jest/globals';
import {
  DEFAULT_FLASH_MS,
  GRID_CELLS,
  TILE_COLORS,
  makeAttempt,
  makeSequence,
  prepareLevels,
  readRules,
  tap,
} from './logic.js';

const level = (number, settings) => ({
  level_id: 100 + number,
  game_id: 1,
  level_number: number,
  settings: { sequence_length: 6, time_limit: 12000, max_errors: 0, flash_ms: 700, ...settings },
});
const game = { game_id: 1, name: 'Matrix', domain_name: 'memory' };

describe('board', () => {
  it('has a different color for each of the 9 tiles', () => {
    expect(TILE_COLORS).toHaveLength(GRID_CELLS);
    expect(new Set(TILE_COLORS).size).toBe(GRID_CELLS);
  });
});

describe('levels', () => {
  it('reads level settings', () => {
    expect(readRules(level(1))).toEqual({
      sequenceLength: 6,
      timeLimit: 12000,
      maxErrors: 0,
      flashMs: 700,
    });
  });

  it('uses a default flash time when the level has none', () => {
    expect(readRules(level(1, { flash_ms: undefined })).flashMs).toBe(DEFAULT_FLASH_MS);
  });

  it('rejects a level without a sequence length or with a bad flash time', () => {
    expect(() => readRules(level(1, { sequence_length: undefined }))).toThrow(/invalid/);
    expect(() => readRules(level(1, { flash_ms: 0 }))).toThrow(/invalid/);
  });

  it('allows every level to have the same pattern length', () => {
    const levels = prepareLevels({ ...game, levels: [level(2), level(1)] });
    expect(levels.map((l) => l.level_number)).toEqual([1, 2]);
  });

  it('checks levels start at 1 and belong to the memory game', () => {
    expect(() => prepareLevels({ ...game, levels: [level(2)] })).toThrow(/start at level 1/);
    expect(() => prepareLevels({ ...game, name: 'Drift', levels: [level(1)] })).toThrow();
  });
});

describe('makeSequence', () => {
  it('makes a repeatable 6-tile pattern of board tiles', () => {
    const sequence = makeSequence(6, 42);
    expect(sequence).toHaveLength(6);
    expect(makeSequence(6, 42)).toEqual(sequence);
    sequence.forEach((cell) => expect(cell >= 0 && cell < GRID_CELLS).toBe(true));
  });

  it('makes a different pattern for a different seed', () => {
    expect(makeSequence(6, 1)).not.toEqual(makeSequence(6, 2));
  });

  it('never lights the same tile twice in a row', () => {
    for (let seed = 0; seed < 50; seed++) {
      const sequence = makeSequence(6, seed);
      sequence.slice(1).forEach((cell, i) => expect(cell).not.toBe(sequence[i]));
    }
  });
});

describe('tap', () => {
  const sequence = [4, 0, 8, 2, 6, 1];

  it('passes the level once the whole pattern is tapped back in order', () => {
    let step = 0;
    const outcomes = sequence.map((cell) => {
      const result = tap(step, sequence, cell);
      step = result.step;
      return result.outcome;
    });
    expect(outcomes).toEqual(['correct', 'correct', 'correct', 'correct', 'correct', 'done']);
  });

  it('taps back just the tiles shown so far in a growing round', () => {
    expect(tap(0, sequence.slice(0, 1), 4)).toEqual({ step: 1, outcome: 'done' });
    expect(tap(1, sequence.slice(0, 3), 0)).toEqual({ step: 2, outcome: 'correct' });
  });

  it('ends the game on a wrong tile', () => {
    expect(tap(2, sequence, 7)).toEqual({ step: 2, outcome: 'lost' });
  });
});

describe('makeAttempt', () => {
  it('builds the level attempt to save', () => {
    expect(
      makeAttempt(level(2), { passed: true, startedAt: 'start', durationMs: 4321.6, errors: 0 })
    ).toEqual({
      level_id: 102,
      started_at: 'start',
      passed: true,
      duration_ms: 4322,
      error_count: 0,
    });
  });
});
