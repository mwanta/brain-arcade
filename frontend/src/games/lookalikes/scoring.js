/**
 * Lookalikes scoring: judging answers, level results and the level attempt saved to the backend.
 */

export const EXPECTED = { new: 'new', repeat: 'seen', lure: 'lookalike' };

/** response: 'new' | 'seen' | 'lookalike' | null (timeout). A timeout is always a slip. */
export function judge(item, response) {
  const correct = response !== null && response !== undefined && response === EXPECTED[item.type];
  return { correct, slip: !correct };
}

/**
 * answers[i] = { response, rtMs, onsetMs, input } for items[i]. A failed level is played to the
 * end, so every item must have an answer.
 * -> { slips, passed, failedAt, durationMs, caughtByBin }
 *   failedAt: the index of the slip that took the count past maxErrors (null if passed).
 *   durationMs: sum of answer times, a timeout counting as the full window.
 *   caughtByBin: { [bin]: { caught, total } } for the bins in this level.
 */
export function levelResult(items, answers, level) {
  if (!Array.isArray(answers) || answers.length !== items.length) {
    throw new Error(`levelResult needs one answer per item (${items.length})`);
  }
  let slips = 0;
  let failedAt = null;
  let durationMs = 0;
  const caughtByBin = {};
  items.forEach((item, i) => {
    const a = answers[i] ?? {};
    const response = a.response ?? null;
    const { slip } = judge(item, response);
    if (slip) {
      slips += 1;
      if (slips > level.maxErrors && failedAt === null) failedAt = item.index;
    }
    durationMs += response === null ? level.timeLimit : Math.max(0, Math.round(a.rtMs ?? 0));
    if (item.type === 'lure') {
      const b = (caughtByBin[item.bin] ??= { caught: 0, total: 0 });
      b.total += 1;
      if (response === 'lookalike') b.caught += 1;
    }
  });
  return { slips, passed: slips <= level.maxErrors, failedAt, durationMs, caughtByBin };
}

/** POST /api/game-plays/:id/attempts body. started_at is UTC ISO with milliseconds. */
export function attemptPayload({ levelId, startedAt, result }) {
  return {
    level_id: levelId,
    passed: result.passed,
    duration_ms: result.durationMs,
    error_count: result.slips,
    started_at: new Date(startedAt).toISOString(),
  };
}
