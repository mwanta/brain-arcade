import { describe, expect, it } from '@jest/globals';
import {
  isLevelOver,
  judgeAnswer,
  levelPassed,
  makeAttempt,
  pointsFor,
  summarizeRun,
} from './scoring.js';

const puzzle = { id: 'mp-4-77', answerIndex: 2 };
const rules = { levelId: 30, levelNumber: 4, timeLimit: 30000, maxErrors: 1, trialCount: 3 };
const correct = (ms = 5000) => ({ puzzleId: 'p', outcome: 'correct', choice: 2, elapsedMs: ms });
const wrong = (ms = 8000) => ({ puzzleId: 'p', outcome: 'wrong', choice: 0, elapsedMs: ms });
const timeout = () => ({ puzzleId: 'p', outcome: 'timeout', choice: null, elapsedMs: 30000 });
const startedAt = '2026-11-29T10:00:00.250Z';

describe('judgeAnswer', () => {
  it('judges right and wrong answers in time', () => {
    expect(judgeAnswer(puzzle, 2, 4321.6, 30000)).toEqual({
      puzzleId: 'mp-4-77',
      outcome: 'correct',
      choice: 2,
      elapsedMs: 4322,
    });
    expect(judgeAnswer(puzzle, 0, 100, 30000)).toMatchObject({ outcome: 'wrong', choice: 0 });
    expect(judgeAnswer(puzzle, 2, 29999, 30000).outcome).toBe('correct');
  });

  it('times out at the limit, or with no choice, and records the full limit', () => {
    for (const [choice, elapsed] of [
      [2, 30000],
      [2, 31500],
      [0, 30000],
      [null, 30000],
      [null, 12000],
    ]) {
      expect(judgeAnswer(puzzle, choice, elapsed, 30000)).toEqual({
        puzzleId: 'mp-4-77',
        outcome: 'timeout',
        choice: null,
        elapsedMs: 30000,
      });
    }
  });

  it('never times out an answer without a limit (practice)', () => {
    expect(judgeAnswer(puzzle, 2, 999999, null)).toMatchObject({
      outcome: 'correct',
      elapsedMs: 999999,
    });
    expect(judgeAnswer(puzzle, null, 50, null)).toMatchObject({
      outcome: 'timeout',
      elapsedMs: 50,
    });
    expect(judgeAnswer(puzzle, 1, -3, null).elapsedMs).toBe(0);
  });
});

describe('level end', () => {
  it('ends once errors exceed max_errors or every puzzle is answered', () => {
    expect(isLevelOver([], rules)).toBe(false);
    expect(isLevelOver([wrong()], rules)).toBe(false);
    expect(isLevelOver([wrong(), timeout()], rules)).toBe(true);
    expect(isLevelOver([correct(), wrong(), correct()], rules)).toBe(true);
  });

  it('passes only with every puzzle answered and errors <= max_errors', () => {
    expect(levelPassed([correct(), wrong(), correct()], rules)).toBe(true);
    expect(levelPassed([correct(), correct()], rules)).toBe(false);
    expect(levelPassed([wrong(), timeout()], rules)).toBe(false);
  });
});

describe('makeAttempt', () => {
  it('builds the level-attempt payload', () => {
    expect(makeAttempt(rules, [correct(5000), timeout(), correct(7250)], startedAt)).toEqual({
      level_id: 30,
      passed: true,
      duration_ms: 42250,
      error_count: 1,
      started_at: startedAt,
    });
  });

  it('fails a level that ended early', () => {
    expect(makeAttempt(rules, [wrong(1000), wrong(2000)], startedAt)).toEqual({
      level_id: 30,
      passed: false,
      duration_ms: 3000,
      error_count: 2,
      started_at: startedAt,
    });
  });

  it('counts a timeout as the full limit even if its result says otherwise', () => {
    const odd = { ...timeout(), elapsedMs: 10 };
    expect(makeAttempt(rules, [odd], startedAt).duration_ms).toBe(30000);
  });
});

describe('pointsFor', () => {
  it('gives 100 plus up to 50 for time left, times the streak bonus', () => {
    expect(pointsFor(correct(0), rules, 0)).toBe(150);
    expect(pointsFor(correct(15000), rules, 0)).toBe(125);
    expect(pointsFor(correct(30000), rules, 0)).toBe(100);
    expect(pointsFor(correct(15000), rules, 1)).toBe(156);
    expect(pointsFor(correct(0), rules, 4)).toBe(300);
    expect(pointsFor(correct(0), rules, 9)).toBe(300);
  });

  it('gives nothing for wrong answers and timeouts', () => {
    expect(pointsFor(wrong(), rules, 3)).toBe(0);
    expect(pointsFor(timeout(), rules, 3)).toBe(0);
  });
});

describe('summarizeRun', () => {
  it('totals the run', () => {
    const log = [
      {
        levelNumber: 1,
        passed: true,
        points: 400,
        results: [correct(2000), correct(4000), wrong()],
      },
      {
        levelNumber: 2,
        passed: true,
        points: 500,
        results: [correct(3000), correct(3000), correct(6000)],
      },
      { levelNumber: 3, passed: false, points: 0, results: [timeout(), wrong()] },
    ];
    expect(summarizeRun(log)).toEqual({
      highestPassed: 2,
      levelsPlayed: 3,
      puzzles: 8,
      correct: 5,
      accuracy: 5 / 8,
      avgCorrectMs: 3600,
      bestStreak: 3,
      points: 900,
    });
  });

  it('handles an empty run', () => {
    expect(summarizeRun([])).toEqual({
      highestPassed: 0,
      levelsPlayed: 0,
      puzzles: 0,
      correct: 0,
      accuracy: 0,
      avgCorrectMs: null,
      bestStreak: 0,
      points: 0,
    });
  });
});
