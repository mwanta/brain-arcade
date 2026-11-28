import { describe, expect, it } from '@jest/globals';
import {
  GRID_CELLS,
  PATTERN_LENGTH,
  TILE_COLORS,
  levelForLength,
  makeAttempt,
  makeSequence,
  prepareLevels,
  readRules,
  startRun,
  tap,
  timeLimitFor,
} from './logic.js';

const level = (number, settings) => ({
  level_id: 100 + number,
  game_id: 1,
  level_number: number,
  settings: { sequence_length: 3, time_limit: 10000, max_errors: 0, ...settings },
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
    expect(readRules(level(1, { sequence_length: 5 }))).toEqual({
      sequenceLength: 5,
      timeLimit: 10000,
      maxErrors: 0,
    });
  });

  it('rejects a level without a sequence length', () => {
    expect(() => readRules(level(1, { sequence_length: undefined }))).toThrow(/invalid/);
  });

  it('sorts levels and checks they start at 1', () => {
    const levels = prepareLevels({
      ...game,
      levels: [level(2, { sequence_length: 5 }), level(1)],
    });
    expect(levels.map((l) => l.level_number)).toEqual([1, 2]);
    expect(() => prepareLevels({ ...game, levels: [level(2)] })).toThrow(/start at level 1/);
  });

  it('needs each level to have a longer pattern than the one before', () => {
    expect(() => prepareLevels({ ...game, levels: [level(1), level(2)] })).toThrow(/longer/);
  });

  it('only accepts the memory game', () => {
    expect(() => prepareLevels({ ...game, name: 'Drift', levels: [level(1)] })).toThrow();
  });
});

describe('makeSequence', () => {
  it('makes a repeatable pattern of board tiles', () => {
    const sequence = makeSequence(7, 42);
    expect(sequence).toHaveLength(7);
    expect(makeSequence(7, 42)).toEqual(sequence);
    sequence.forEach((cell) => expect(cell >= 0 && cell < GRID_CELLS).toBe(true));
  });

  it('never lights the same tile twice in a row', () => {
    for (let seed = 0; seed < 50; seed++) {
      const sequence = makeSequence(10, seed);
      sequence.slice(1).forEach((cell, i) => expect(cell).not.toBe(sequence[i]));
    }
  });
});

describe('tap', () => {
  const sequence = [4, 0, 8, 2, 6];

  it('starts with a one-tile round', () => {
    expect(startRun()).toEqual({ length: 1, step: 0 });
  });

  it('adds one tile to the same pattern each round, with no last round', () => {
    let run = startRun();
    for (let length = 1; length <= sequence.length; length++) {
      const outcomes = [];
      for (let i = 0; i < length; i++) {
        const result = tap(run, sequence, sequence[i]);
        run = result.run;
        outcomes.push(result.outcome);
      }
      expect(outcomes.at(-1)).toBe('round');
      expect(outcomes.slice(0, -1).every((o) => o === 'correct')).toBe(true);
      expect(run).toEqual({ length: length + 1, step: 0 });
    }
  });

  it('ends the game on a wrong tile', () => {
    const run = { length: 3, step: 1 };
    expect(tap(run, sequence, 7)).toEqual({ run, outcome: 'lost' });
  });
});

describe('levels as milestones', () => {
  const r = [
    { sequenceLength: 3, timeLimit: 10000 },
    { sequenceLength: 5, timeLimit: 10000 },
    { sequenceLength: 7, timeLimit: 8000 },
  ];

  it('puts each round in the level whose length it reaches', () => {
    expect([1, 3, 4, 5, 6, 7, 8, 40].map((n) => levelForLength(r, n))).toEqual([
      0, 0, 1, 1, 2, 2, -1, -1,
    ]);
  });

  it("uses the last level's time limit after the last level", () => {
    expect(timeLimitFor(r, 2)).toBe(10000);
    expect(timeLimitFor(r, 7)).toBe(8000);
    expect(timeLimitFor(r, 30)).toBe(8000);
  });

  it('makes a pattern long enough to be endless', () => {
    expect(makeSequence(PATTERN_LENGTH, 1)).toHaveLength(PATTERN_LENGTH);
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
