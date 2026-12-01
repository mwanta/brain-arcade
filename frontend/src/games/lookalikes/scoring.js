/**
 * Lookalikes scoring: judging answers, level results, the backend payloads and the MST-style
 * rates (REC and LDI) computed from stored trial rows.
 */

export const EXPECTED = { new: 'new', repeat: 'seen', lure: 'lookalike' };
export const RESPONSES = ['new', 'seen', 'lookalike'];
export const INPUTS = ['key', 'click', 'tap'];
export const MAX_RT_MS = 600000;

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

/** Stream items + answers -> trial rows for POST .../attempts/:attempt_id/trials. */
export function trialRows(items, answers) {
  return items.map((item, i) => {
    const a = answers[i] ?? {};
    const response = a.response ?? null;
    const answered = response !== null;
    return {
      trial_number: item.index,
      trial_type: item.type,
      stimulus: item.code,
      ref_trial: item.ref ?? null,
      similarity: item.type === 'lure' ? item.bin : null,
      response,
      correct: judge(item, response).correct,
      onset_ms: Math.max(0, Math.round(a.onsetMs ?? 0)),
      rt_ms: answered ? Math.min(MAX_RT_MS, Math.max(0, Math.round(a.rtMs ?? 0))) : null,
      input: answered ? (a.input ?? null) : null,
    };
  });
}

const rate = (k, n) => (n > 0 ? k / n : null);
const diff = (a, b) => (a === null || b === null ? null : a - b);

/**
 * Raw REC/LDI rates from trial rows (backend shape). Rates use answered trials only; timeouts
 * are counted separately. "Eligible" new trials come after the level's opening
 * (trial_number > lagMin).
 *   rec = p(seen | repeat) - p(seen | eligible new)
 *   ldi = p(lookalike | lure) - p(lookalike | eligible new)
 *   recAll, ldiAll: the same over all new trials
 *   bias = p(lookalike | repeat) - p(lookalike | new, all)
 * Each is null when a denominator is 0. counts use the column names of the backend views.
 */
export function rates(trials, lagMin) {
  const c = {
    n_new: 0,
    n_new_eligible: 0,
    new_seen: 0,
    new_lookalike: 0,
    new_eligible_seen: 0,
    new_eligible_lookalike: 0,
    n_repeat: 0,
    repeat_seen: 0,
    repeat_lookalike: 0,
    n_lure: 0,
    lure_lookalike: 0,
    timeouts: 0,
  };
  const bins = new Map();
  for (const t of trials) {
    if (t.trial_type === 'lure') {
      const b = bins.get(t.similarity) ?? { bin: t.similarity, answered: 0, lookalike: 0 };
      bins.set(t.similarity, b);
      if (t.response !== null && t.response !== undefined) {
        b.answered += 1;
        if (t.response === 'lookalike') b.lookalike += 1;
      }
    }
    if (t.response === null || t.response === undefined) {
      c.timeouts += 1;
      continue;
    }
    const seen = t.response === 'seen' ? 1 : 0;
    const look = t.response === 'lookalike' ? 1 : 0;
    if (t.trial_type === 'new') {
      c.n_new += 1;
      c.new_seen += seen;
      c.new_lookalike += look;
      if (t.trial_number > lagMin) {
        c.n_new_eligible += 1;
        c.new_eligible_seen += seen;
        c.new_eligible_lookalike += look;
      }
    } else if (t.trial_type === 'repeat') {
      c.n_repeat += 1;
      c.repeat_seen += seen;
      c.repeat_lookalike += look;
    } else if (t.trial_type === 'lure') {
      c.n_lure += 1;
      c.lure_lookalike += look;
    }
  }
  const hit = rate(c.repeat_seen, c.n_repeat);
  const lureHit = rate(c.lure_lookalike, c.n_lure);
  return {
    rec: diff(hit, rate(c.new_eligible_seen, c.n_new_eligible)),
    ldi: diff(lureHit, rate(c.new_eligible_lookalike, c.n_new_eligible)),
    recAll: diff(hit, rate(c.new_seen, c.n_new)),
    ldiAll: diff(lureHit, rate(c.new_lookalike, c.n_new)),
    bias: diff(rate(c.repeat_lookalike, c.n_repeat), rate(c.new_lookalike, c.n_new)),
    counts: c,
    perBin: [...bins.values()]
      .sort((a, b) => a.bin - b.bin)
      .map((b) => ({ ...b, rate: rate(b.lookalike, b.answered) })),
  };
}
