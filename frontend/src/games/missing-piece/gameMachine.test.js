import { describe, expect, it } from '@jest/globals';
import {
  CORRECT_FEEDBACK_MS,
  MIN_FEEDBACK_MS,
  TIMEOUT_FEEDBACK_MS,
  WRONG_FEEDBACK_MS,
  createGame,
  errorsLeft,
  gameReducer,
  nextWakeAt,
} from './gameMachine.js';
import { prepareLevels } from './settings.js';

const TABLE = [
  [1, 20000, 1, 3, 1, 1, 4],
  [2, 20000, 1, 3, 1, 2, 4],
  [3, 25000, 1, 3, 2, 1, 8],
  [4, 30000, 1, 3, 2, 2, 8],
  [5, 30000, 1, 3, 2, 3, 8],
  [6, 35000, 1, 3, 3, 1, 8],
  [7, 40000, 1, 3, 3, 2, 8],
  [8, 40000, 1, 3, 3, 3, 8],
  [9, 45000, 1, 3, 4, 2, 8],
  [10, 45000, 1, 3, 4, 3, 8],
];
const LEVELS = prepareLevels({
  game_id: 5,
  name: 'Missing Piece',
  domain_name: 'logical_reasoning',
  levels: TABLE.map(([n, time, errors, trials, rules, kinds, options]) => ({
    level_id: 26 + n,
    game_id: 5,
    level_number: n,
    settings: {
      time_limit: time,
      max_errors: errors,
      trial_count: trials,
      rule_count: rules,
      rule_kinds: kinds,
      option_count: options,
    },
  })),
});

const WALL = Date.UTC(2026, 10, 29, 9, 30, 0, 125);
const step = gameReducer;
const begin = (state, now = 1000) => step(state, { type: 'beginLevel', now, wallNow: WALL + now });
const wrongChoice = (state) => (state.puzzle.answerIndex + 1) % state.puzzle.options.length;

const deepFreeze = (o) => {
  Object.values(o).forEach((v) => v && typeof v === 'object' && deepFreeze(v));
  return Object.freeze(o);
};

/** Plays a scored game to the end with a strategy; answers `thinkMs` after each puzzle shows. */
function play(strategy, { runSeed = 1, thinkMs = 2000, levels = LEVELS } = {}) {
  let state = createGame({ levels, runSeed });
  let now = 0;
  const seen = [];
  while (state.phase !== 'over') {
    seen.push(state.phase);
    if (state.phase === 'levelIntro') state = begin(state, (now += 500));
    else if (state.phase === 'puzzle') {
      now = state.shownAt + thinkMs;
      state = step(state, { type: 'answer', choice: strategy(state), now });
    } else if (state.phase === 'feedback') {
      now = nextWakeAt(state);
      state = step(state, { type: 'tick', now });
    } else state = step(state, { type: 'continue', now: (now += 100) });
    if (seen.length > 500) throw new Error('game did not end');
  }
  return state;
}

describe('createGame', () => {
  it('starts at the first level intro with an empty run', () => {
    const state = createGame({ levels: LEVELS, runSeed: 7 });
    expect(state).toMatchObject({
      mode: 'scored',
      phase: 'levelIntro',
      levelIndex: 0,
      level: LEVELS[0],
      puzzles: [],
      puzzle: null,
      shownAt: null,
      deadline: null,
      results: [],
      feedback: null,
      log: [],
      points: 0,
      lastPoints: 0,
      streak: 0,
      bestStreak: 0,
      levelStartedAt: null,
      outcome: null,
    });
    expect(nextWakeAt(state)).toBeNull();
  });

  it('starts practice at the chosen level', () => {
    expect(
      createGame({ levels: LEVELS, runSeed: 1, mode: 'practice', practiceLevelIndex: 4 })
    ).toMatchObject({ mode: 'practice', levelIndex: 4, level: LEVELS[4] });
    expect(() => createGame({ levels: [], runSeed: 1 })).toThrow('at least one level');
    expect(() => createGame({ levels: LEVELS, runSeed: 1, mode: 'timed' })).toThrow('mode');
  });
});

describe('scored game', () => {
  it('clears all ten levels when every answer is right', () => {
    const state = play((s) => s.puzzle.answerIndex);
    expect(state.outcome).toBe('cleared');
    expect(state.log).toHaveLength(10);
    expect(state.log.every((entry) => entry.passed && entry.attempt.passed)).toBe(true);
    expect(state.log.map((entry) => entry.levelNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(state.log.map((entry) => entry.attempt.level_id)).toEqual(LEVELS.map((l) => l.levelId));
    for (const entry of state.log) {
      expect(entry.attempt).toMatchObject({ duration_ms: 6000, error_count: 0 });
      expect(entry.results).toHaveLength(3);
    }
    expect(state.streak).toBe(30);
    expect(state.bestStreak).toBe(30);
    expect(state.points).toBe(state.log.reduce((sum, e) => sum + e.points, 0));
  });

  it('fails level 1 after two wrong answers', () => {
    const state = play(wrongChoice);
    expect(state.outcome).toBe('failed');
    expect(state.log).toHaveLength(1);
    expect(state.log[0].results).toHaveLength(2);
    expect(state.log[0].attempt).toMatchObject({
      level_id: 27,
      passed: false,
      error_count: 2,
      duration_ms: 4000,
    });
    expect(state.points).toBe(0);
  });

  it('passes a level with one mistake', () => {
    let calls = 0;
    const state = play((s) => (calls++ === 1 ? wrongChoice(s) : s.puzzle.answerIndex), {
      levels: LEVELS.slice(0, 1),
    });
    expect(state.outcome).toBe('cleared');
    expect(state.log[0].attempt).toMatchObject({ passed: true, error_count: 1 });
  });

  it('times out at the deadline and records the full limit', () => {
    let state = begin(createGame({ levels: LEVELS, runSeed: 3 }), 1000);
    expect(state).toMatchObject({ phase: 'puzzle', shownAt: 1000, deadline: 21000 });
    expect(nextWakeAt(state)).toBe(21000);
    expect(step(state, { type: 'tick', now: 20999 })).toBe(state);
    state = step(state, { type: 'tick', now: 21004 });
    expect(state.phase).toBe('feedback');
    expect(state.feedback.result).toEqual({
      puzzleId: state.puzzle.id,
      outcome: 'timeout',
      choice: null,
      elapsedMs: 20000,
    });
    expect(state.feedback.until).toBe(21004 + TIMEOUT_FEEDBACK_MS);
    expect(nextWakeAt(state)).toBe(state.feedback.until);
  });

  it('counts an answer that arrives at the deadline as a timeout', () => {
    const state = begin(createGame({ levels: LEVELS, runSeed: 3 }), 0);
    const late = step(state, { type: 'answer', choice: state.puzzle.answerIndex, now: 20000 });
    expect(late.feedback.result).toMatchObject({ outcome: 'timeout', elapsedMs: 20000 });
  });

  it('records the first answer only', () => {
    const state = begin(createGame({ levels: LEVELS, runSeed: 3 }), 0);
    const answered = step(state, { type: 'answer', choice: state.puzzle.answerIndex, now: 1500 });
    expect(answered.feedback).toMatchObject({
      result: { outcome: 'correct', elapsedMs: 1500 },
      until: 1500 + CORRECT_FEEDBACK_MS,
      canSkipAt: 1500 + MIN_FEEDBACK_MS,
    });
    expect(step(answered, { type: 'answer', choice: 0, now: 1600 })).toBe(answered);
    const wrong = step(state, { type: 'answer', choice: wrongChoice(state), now: 1500 });
    expect(wrong.feedback.until).toBe(1500 + WRONG_FEEDBACK_MS);
  });

  it('ignores continue before MIN_FEEDBACK_MS and moves on after it', () => {
    const state = begin(createGame({ levels: LEVELS, runSeed: 3 }), 0);
    const answered = step(state, { type: 'answer', choice: wrongChoice(state), now: 1000 });
    expect(step(answered, { type: 'continue', now: 1000 + MIN_FEEDBACK_MS - 1 })).toBe(answered);
    const next = step(answered, { type: 'continue', now: 1000 + MIN_FEEDBACK_MS });
    expect(next).toMatchObject({ phase: 'puzzle', puzzleIndex: 1, shownAt: 1600, deadline: 21600 });
    expect(errorsLeft(next)).toBe(0);
  });

  it('moves on by itself once feedback.until passes', () => {
    const state = begin(createGame({ levels: LEVELS, runSeed: 3 }), 0);
    const answered = step(state, { type: 'answer', choice: state.puzzle.answerIndex, now: 1000 });
    expect(step(answered, { type: 'tick', now: 1000 + CORRECT_FEEDBACK_MS - 1 })).toBe(answered);
    expect(step(answered, { type: 'tick', now: 1000 + CORRECT_FEEDBACK_MS })).toMatchObject({
      phase: 'puzzle',
      puzzleIndex: 1,
    });
  });

  it('sets started_at from wallNow when the level begins', () => {
    const state = begin(createGame({ levels: LEVELS, runSeed: 3 }), 2500);
    expect(state.levelStartedAt).toBe('2026-11-29T09:30:02.625Z');
    const done = play((s) => s.puzzle.answerIndex, { levels: LEVELS.slice(0, 1) });
    expect(done.log[0].attempt.started_at).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  });

  it('returns the same state for actions that do not apply', () => {
    const intro = createGame({ levels: LEVELS, runSeed: 3 });
    const puzzle = begin(intro, 0);
    const feedback = step(puzzle, { type: 'answer', choice: puzzle.puzzle.answerIndex, now: 900 });
    let levelDone = feedback;
    while (levelDone.phase !== 'levelDone') {
      levelDone =
        levelDone.phase === 'puzzle'
          ? step(levelDone, {
              type: 'answer',
              choice: levelDone.puzzle.answerIndex,
              now: levelDone.shownAt + 10,
            })
          : step(levelDone, { type: 'tick', now: nextWakeAt(levelDone) });
    }
    const over = step(levelDone, { type: 'quit' });
    const cases = [
      [intro, { type: 'answer', choice: 0, now: 5 }],
      [intro, { type: 'tick', now: 99999 }],
      [intro, { type: 'continue', now: 99999 }],
      [intro, { type: 'changeLevel', levelIndex: 3 }],
      [puzzle, { type: 'beginLevel', now: 5, wallNow: WALL }],
      [puzzle, { type: 'continue', now: 99999 }],
      [puzzle, { type: 'answer', choice: 99, now: 10 }],
      [puzzle, { type: 'answer', choice: -1, now: 10 }],
      [puzzle, { type: 'answer', choice: 1.5, now: 10 }],
      [puzzle, { type: 'answer', choice: null, now: 10 }],
      [feedback, { type: 'answer', choice: 0, now: 1000 }],
      [feedback, { type: 'beginLevel', now: 1000, wallNow: WALL }],
      [levelDone, { type: 'answer', choice: 0, now: 99999 }],
      [levelDone, { type: 'tick', now: 99999 }],
      [over, { type: 'continue', now: 99999 }],
      [over, { type: 'quit' }],
      [over, { type: 'tick', now: 99999 }],
      [puzzle, { type: 'unknown' }],
    ];
    for (const [state, action] of cases) expect(step(state, action)).toBe(state);
  });

  it('goes from levelDone to the next level intro, or to over after the last level', () => {
    const one = play((s) => s.puzzle.answerIndex, { levels: LEVELS.slice(0, 2) });
    expect(one.outcome).toBe('cleared');
    let state = begin(createGame({ levels: LEVELS.slice(0, 2), runSeed: 1 }), 0);
    while (state.phase !== 'levelDone') {
      state =
        state.phase === 'puzzle'
          ? step(state, {
              type: 'answer',
              choice: state.puzzle.answerIndex,
              now: state.shownAt + 10,
            })
          : step(state, { type: 'tick', now: nextWakeAt(state) });
    }
    expect(state.outcome).toBeNull();
    expect(step(state, { type: 'continue', now: 1 })).toMatchObject({
      phase: 'levelIntro',
      levelIndex: 1,
      level: LEVELS[1],
      results: [],
      log: state.log,
    });
  });

  it('quits without adding a log entry', () => {
    const state = begin(createGame({ levels: LEVELS, runSeed: 3 }), 0);
    const quit = step(state, { type: 'quit' });
    expect(quit).toMatchObject({ phase: 'over', outcome: 'quit', log: [], deadline: null });
    expect(nextWakeAt(quit)).toBeNull();
  });

  it('awards display points with a streak bonus and resets the streak on a mistake', () => {
    let state = begin(createGame({ levels: LEVELS, runSeed: 3 }), 0);
    state = step(state, { type: 'answer', choice: state.puzzle.answerIndex, now: 0 });
    expect(state).toMatchObject({ lastPoints: 150, points: 150, streak: 1 });
    state = step(state, { type: 'continue', now: 1000 });
    state = step(state, { type: 'answer', choice: state.puzzle.answerIndex, now: 11000 });
    expect(state).toMatchObject({ lastPoints: 156, points: 306, streak: 2, bestStreak: 2 });
    state = step(state, { type: 'continue', now: 12000 });
    state = step(state, { type: 'answer', choice: wrongChoice(state), now: 13000 });
    expect(state).toMatchObject({ lastPoints: 0, points: 306, streak: 0, bestStreak: 2 });
  });

  it('is deterministic and never mutates its input (StrictMode runs reducers twice)', () => {
    const a = play((s) => s.puzzle.answerIndex, { runSeed: 77 });
    const b = play((s) => s.puzzle.answerIndex, { runSeed: 77 });
    expect(a).toEqual(b);
    const intro = deepFreeze(createGame({ levels: LEVELS, runSeed: 5 }));
    const first = begin(intro, 0);
    expect(begin(intro, 0)).toEqual(first);
    const frozen = deepFreeze(first);
    expect(() => step(frozen, { type: 'answer', choice: 0, now: 10 })).not.toThrow();
    expect(() => step(frozen, { type: 'tick', now: 99999 })).not.toThrow();
  });
});

describe('practice', () => {
  const practice = (index = 2) =>
    begin(
      createGame({ levels: LEVELS, runSeed: 11, mode: 'practice', practiceLevelIndex: index }),
      0
    );

  it('is untimed and never moves on by itself', () => {
    const state = practice();
    expect(state).toMatchObject({ phase: 'puzzle', deadline: null });
    expect(nextWakeAt(state)).toBeNull();
    expect(step(state, { type: 'tick', now: 10 ** 9 })).toBe(state);
    const answered = step(state, {
      type: 'answer',
      choice: state.puzzle.answerIndex,
      now: 10 ** 7,
    });
    expect(answered.feedback).toMatchObject({ result: { outcome: 'correct' }, until: null });
    expect(nextWakeAt(answered)).toBeNull();
    expect(step(answered, { type: 'tick', now: 10 ** 9 })).toBe(answered);
    expect(answered.points).toBe(0);
  });

  it('serves new puzzles without end and keeps no log', () => {
    let state = practice();
    const ids = new Set();
    for (let i = 0; i < 40; i++) {
      ids.add(state.puzzle.id + state.puzzle.cells.map((c) => c.shape).join(''));
      const choice = i % 3 ? state.puzzle.answerIndex : wrongChoice(state);
      state = step(state, { type: 'answer', choice, now: i * 1000 + 100 });
      state = step(state, { type: 'continue', now: i * 1000 + 100 + MIN_FEEDBACK_MS });
      expect(state.phase).toBe('puzzle');
    }
    expect(ids.size).toBe(40);
    expect(state.log).toEqual([]);
    expect(state.outcome).toBeNull();
    expect(state.puzzle.levelNumber).toBe(3);
  });

  it('changes level and never repeats a puzzle after switching back', () => {
    const state = practice(0);
    const first = state.puzzle;
    const moved = step(state, { type: 'changeLevel', levelIndex: 6 });
    expect(moved).toMatchObject({
      phase: 'levelIntro',
      levelIndex: 6,
      level: LEVELS[6],
      puzzle: null,
    });
    const back = begin(step(moved, { type: 'changeLevel', levelIndex: 0 }), 5000);
    expect(back.puzzle.levelNumber).toBe(1);
    expect(back.puzzle).not.toEqual(first);
    expect(step(moved, { type: 'changeLevel', levelIndex: 6 })).toBe(moved);
    expect(step(moved, { type: 'changeLevel', levelIndex: 10 })).toBe(moved);
    const scored = begin(createGame({ levels: LEVELS, runSeed: 1 }), 0);
    expect(step(scored, { type: 'changeLevel', levelIndex: 2 })).toBe(scored);
  });
});
