// Judging answers, ending levels, the attempt payload and the display-only points.

const isError = (result) => result.outcome !== 'correct';

export function countErrors(results) {
  return results.filter(isError).length;
}

/**
 * Judge one answer. A null choice, or an answer at or after the limit, is a timeout. elapsedMs
 * is rounded and capped at the limit, so a timeout records the full limit.
 *
 * @param {{ id: string, answerIndex: number }} puzzle
 * @param {number | null} choice 0-based option index, or null when time ran out.
 * @param {number} elapsedMs Time since the puzzle appeared.
 * @param {number | null} timeLimit Limit in ms, or null for no limit (practice).
 * @returns {{ puzzleId: string, outcome: 'correct' | 'wrong' | 'timeout',
 *   choice: number | null, elapsedMs: number }}
 */
export function judgeAnswer(puzzle, choice, elapsedMs, timeLimit) {
  const limited = timeLimit !== null && timeLimit !== undefined;
  const timedOut = choice === null || choice === undefined || (limited && elapsedMs >= timeLimit);
  let elapsed = Math.round(Math.max(0, elapsedMs));
  if (limited) elapsed = timedOut ? timeLimit : Math.min(elapsed, timeLimit);
  return {
    puzzleId: puzzle.id,
    outcome: timedOut ? 'timeout' : choice === puzzle.answerIndex ? 'correct' : 'wrong',
    choice: timedOut ? null : choice,
    elapsedMs: elapsed,
  };
}

/** The level ends once errors exceed maxErrors or every puzzle has been answered. */
export function isLevelOver(results, rules) {
  return countErrors(results) > rules.maxErrors || results.length >= rules.trialCount;
}

/** Every puzzle answered with errors <= maxErrors. */
export function levelPassed(results, rules) {
  return results.length === rules.trialCount && countErrors(results) <= rules.maxErrors;
}

/**
 * The level-attempt payload for the API. duration_ms counts each timeout as the full limit.
 *
 * @returns {{ level_id: number, passed: boolean, duration_ms: number, error_count: number,
 *   started_at: string }}
 */
export function makeAttempt(rules, results, startedAtIso) {
  const duration = results.reduce(
    (sum, r) => sum + (r.outcome === 'timeout' ? rules.timeLimit : r.elapsedMs),
    0
  );
  return {
    level_id: rules.levelId,
    passed: levelPassed(results, rules),
    duration_ms: Math.round(duration),
    error_count: countErrors(results),
    started_at: startedAtIso,
  };
}

/** Streak bonus steps: +25% per correct answer in a row before this one, up to +100%. */
export const MAX_STREAK_BONUS_STEPS = 4;

/**
 * Display-only points for one result: 100 plus up to 50 for the share of time left, times the
 * streak bonus. Wrong answers and timeouts score 0.
 */
export function pointsFor(result, rules, streakBefore) {
  if (result.outcome !== 'correct') return 0;
  const limit = rules.timeLimit;
  const timeLeftShare =
    limit > 0 ? Math.max(0, Math.min(1, (limit - result.elapsedMs) / limit)) : 0;
  const bonus = 1 + 0.25 * Math.min(Math.max(streakBefore, 0), MAX_STREAK_BONUS_STEPS);
  return Math.round((100 + 50 * timeLeftShare) * bonus);
}

/**
 * Totals for the run summary.
 *
 * @param {Array<{ levelNumber: number, results: object[], passed: boolean, points?: number }>}
 *   log One entry per level played.
 * @returns {{ highestPassed: number, levelsPlayed: number, puzzles: number, correct: number,
 *   accuracy: number, avgCorrectMs: number | null, bestStreak: number, points: number }}
 */
export function summarizeRun(log) {
  const results = log.flatMap((entry) => entry.results);
  const correct = results.filter((r) => r.outcome === 'correct');
  let streak = 0;
  let bestStreak = 0;
  for (const r of results) {
    streak = r.outcome === 'correct' ? streak + 1 : 0;
    bestStreak = Math.max(bestStreak, streak);
  }
  return {
    highestPassed: log.reduce((best, e) => (e.passed ? Math.max(best, e.levelNumber) : best), 0),
    levelsPlayed: log.length,
    puzzles: results.length,
    correct: correct.length,
    accuracy: results.length ? correct.length / results.length : 0,
    avgCorrectMs: correct.length
      ? Math.round(correct.reduce((sum, r) => sum + r.elapsedMs, 0) / correct.length)
      : null,
    bestStreak,
    points: log.reduce((sum, e) => sum + (e.points ?? 0), 0),
  };
}
