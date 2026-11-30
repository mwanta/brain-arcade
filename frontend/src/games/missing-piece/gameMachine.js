// The whole game as a pure reducer. It never reads the clock: actions carry `now`
// (performance.now() ms) and beginLevel also carries `wallNow` (epoch ms) for started_at.
//
// Scored:   levelIntro -> puzzle -> feedback -> (puzzle | levelDone) -> (levelIntro | over)
// Practice: levelIntro -> puzzle -> feedback -> puzzle -> ... with no clock, log or attempts.
import { generateLevelPuzzles, generatePracticePuzzle } from './generator.js';
import {
  countErrors,
  isLevelOver,
  judgeAnswer,
  levelPassed,
  makeAttempt,
  pointsFor,
} from './scoring.js';

/** How long feedback stays up before a scored game moves on by itself. */
export const CORRECT_FEEDBACK_MS = 900;
export const WRONG_FEEDBACK_MS = 3500;
export const TIMEOUT_FEEDBACK_MS = 3500;
/** Feedback can be skipped this long after it appears. */
export const MIN_FEEDBACK_MS = 600;

const FEEDBACK_MS = {
  correct: CORRECT_FEEDBACK_MS,
  wrong: WRONG_FEEDBACK_MS,
  timeout: TIMEOUT_FEEDBACK_MS,
};

function atLevelIntro(state, levelIndex) {
  return {
    ...state,
    phase: 'levelIntro',
    levelIndex,
    level: state.levels[levelIndex],
    puzzles: [],
    puzzleIndex: 0,
    puzzle: null,
    shownAt: null,
    deadline: null,
    results: [],
    feedback: null,
    levelPoints: 0,
    levelStartedAt: null,
  };
}

/**
 * A new game in the levelIntro phase.
 *
 * @param {{ levels: object[], runSeed: number, mode?: 'scored' | 'practice',
 *   practiceLevelIndex?: number }} options levels come from prepareLevels.
 */
export function createGame({ levels, runSeed, mode = 'scored', practiceLevelIndex = 0 }) {
  if (!Array.isArray(levels) || levels.length === 0) {
    throw new Error('Missing Piece needs at least one level.');
  }
  if (mode !== 'scored' && mode !== 'practice') throw new Error(`Unknown mode "${mode}".`);
  const start =
    mode === 'practice'
      ? Math.min(Math.max(Math.trunc(practiceLevelIndex) || 0, 0), levels.length - 1)
      : 0;
  return atLevelIntro(
    {
      mode,
      levels,
      runSeed: runSeed >>> 0,
      log: [],
      points: 0,
      lastPoints: 0,
      streak: 0,
      bestStreak: 0,
      practiceServed: 0,
      outcome: null,
    },
    start
  );
}

function showPuzzle(state, puzzles, puzzleIndex, now) {
  return {
    ...state,
    phase: 'puzzle',
    puzzles,
    puzzleIndex,
    puzzle: puzzles[puzzleIndex],
    shownAt: now,
    deadline: state.mode === 'scored' ? now + state.level.timeLimit : null,
    feedback: null,
  };
}

// Practice puzzles are numbered across the whole sitting, so switching levels never repeats one.
function nextPracticePuzzle(state) {
  return generatePracticePuzzle(state.level, state.runSeed, state.practiceServed);
}

function record(state, choice, now) {
  const scored = state.mode === 'scored';
  const result = judgeAnswer(
    state.puzzle,
    choice,
    now - state.shownAt,
    scored ? state.level.timeLimit : null
  );
  const lastPoints = scored ? pointsFor(result, state.level, state.streak) : 0;
  const streak = result.outcome === 'correct' ? state.streak + 1 : 0;
  return {
    ...state,
    phase: 'feedback',
    deadline: null,
    results: [...state.results, result],
    feedback: {
      result,
      until: scored ? now + FEEDBACK_MS[result.outcome] : null,
      canSkipAt: now + MIN_FEEDBACK_MS,
    },
    points: state.points + lastPoints,
    levelPoints: state.levelPoints + lastPoints,
    lastPoints,
    streak,
    bestStreak: Math.max(state.bestStreak, streak),
  };
}

function endLevel(state) {
  const passed = levelPassed(state.results, state.level);
  const entry = {
    levelId: state.level.levelId,
    levelNumber: state.level.levelNumber,
    results: state.results,
    attempt: makeAttempt(state.level, state.results, state.levelStartedAt),
    passed,
    points: state.levelPoints,
  };
  const lastLevel = state.levelIndex === state.levels.length - 1;
  return {
    ...state,
    phase: 'levelDone',
    deadline: null,
    feedback: null,
    log: [...state.log, entry],
    outcome: !passed ? 'failed' : lastLevel ? 'cleared' : null,
  };
}

function leaveFeedback(state, now) {
  if (state.mode === 'practice') {
    const puzzles = [...state.puzzles, nextPracticePuzzle(state)];
    return showPuzzle(
      { ...state, practiceServed: state.practiceServed + 1 },
      puzzles,
      puzzles.length - 1,
      now
    );
  }
  if (isLevelOver(state.results, state.level)) return endLevel(state);
  return showPuzzle(state, state.puzzles, state.puzzleIndex + 1, now);
}

/**
 * Actions (any action that does not apply returns the same state object):
 * - { type: 'beginLevel', now, wallNow }: levelIntro -> first puzzle.
 * - { type: 'answer', choice, now }: only in the puzzle phase; choice is a 0-based option index.
 * - { type: 'tick', now }: times out a puzzle at its deadline; ends scored feedback at its `until`.
 * - { type: 'continue', now }: skips feedback once now >= canSkipAt; leaves levelDone.
 * - { type: 'changeLevel', levelIndex }: practice only; back to that level's intro.
 * - { type: 'quit' }: ends the game with outcome 'quit' and no log entry.
 */
export function gameReducer(state, action) {
  switch (action.type) {
    case 'beginLevel': {
      if (state.phase !== 'levelIntro') return state;
      const practice = state.mode === 'practice';
      const puzzles = practice
        ? [nextPracticePuzzle(state)]
        : generateLevelPuzzles(state.level, state.runSeed);
      const started = {
        ...state,
        practiceServed: practice ? state.practiceServed + 1 : state.practiceServed,
        levelStartedAt: new Date(action.wallNow).toISOString(),
      };
      return showPuzzle(started, puzzles, 0, action.now);
    }
    case 'answer': {
      if (state.phase !== 'puzzle') return state;
      const { choice } = action;
      if (!Number.isInteger(choice) || choice < 0 || choice >= state.puzzle.options.length) {
        return state;
      }
      return record(state, choice, action.now);
    }
    case 'tick':
      if (state.phase === 'puzzle' && state.deadline !== null && action.now >= state.deadline) {
        return record(state, null, action.now);
      }
      if (
        state.phase === 'feedback' &&
        state.feedback.until !== null &&
        action.now >= state.feedback.until
      ) {
        return leaveFeedback(state, action.now);
      }
      return state;
    case 'continue':
      if (state.phase === 'feedback' && action.now >= state.feedback.canSkipAt) {
        return leaveFeedback(state, action.now);
      }
      if (state.phase === 'levelDone') {
        return state.outcome
          ? { ...state, phase: 'over' }
          : atLevelIntro(state, state.levelIndex + 1);
      }
      return state;
    case 'changeLevel': {
      const index = action.levelIndex;
      if (state.mode !== 'practice' || state.phase === 'over') return state;
      if (!Number.isInteger(index) || index < 0 || index >= state.levels.length) return state;
      if (index === state.levelIndex && state.phase === 'levelIntro') return state;
      return atLevelIntro(state, index);
    }
    case 'quit':
      if (state.phase === 'over') return state;
      return { ...state, phase: 'over', outcome: 'quit', deadline: null, feedback: null };
    default:
      return state;
  }
}

/** The next performance.now() time a tick is due (a deadline or feedback.until), or null. */
export function nextWakeAt(state) {
  if (state.phase === 'puzzle') return state.deadline;
  if (state.phase === 'feedback') return state.feedback.until;
  return null;
}

/** Wrong answers plus timeouts in the current level. */
export function errorsSoFar(state) {
  return countErrors(state.results);
}

/** Mistakes the player can still make in this level; never below 0. */
export function errorsLeft(state) {
  return Math.max(0, state.level.maxErrors - errorsSoFar(state));
}
