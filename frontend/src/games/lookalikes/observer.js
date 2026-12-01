/**
 * Lookalikes simulated player ("observer"), for calibration and harness checks. Every number
 * comes from responseModel.json (shared with the backend's pytest and the seed SQL); its
 * `formula` field is the authority for how the keys combine.
 *
 * Not used by the game UI (it imports a JSON module).
 */
import { createRng } from '../drift/random.js';
import MODEL from './responseModel.json' with { type: 'json' };
import { levelResult } from './scoring.js';
import { buildLevel, levelSeed } from './stream.js';

export { MODEL };

// Reference points that the model's key names carry ("...From3", "...From20", "...After60").
const STRESS_NEUTRAL = 3;
const TIMEOUT_AGE_FROM = 20;
const EXTRA_AGE_FROM = 60;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const flag = (v) => (v ? 1 : 0);

/** p(lookalike | lure) for one lure item and player. Missing check-in answers contribute 0. */
export function lureProbability(item, player, m = MODEL) {
  const L = m.lure;
  const age = player.age;
  const bin = String(item.bin);
  const ageTerm =
    L.slopeAfterPeak * Math.max(0, age - L.peakAge) +
    L.extraSlopeAfter60 * Math.max(0, age - EXTRA_AGE_FROM);
  const stress =
    player.stress === null || player.stress === undefined ? STRESS_NEUTRAL : player.stress;
  const p =
    L.base +
    L.binOffset[bin] +
    L.ageMultByBin[bin] * ageTerm +
    L.skill * ((player.skill ?? m.skill.mean) - m.skill.mean) +
    L.lagPenaltyPerStep * Math.max(0, (item.lag ?? 0) - L.lagPenaltyFrom) +
    L.practiceLn * Math.log(Math.max(1, player.playNumber ?? 1)) +
    L.sleptUnder6h * flag(player.sleptUnder6h) +
    L.stressPerPointFrom3 * (stress - STRESS_NEUTRAL) +
    L.exercised * flag(player.exercised);
  return clamp(p, L.min, L.max);
}

/** p(seen | repeat). */
export function repeatProbability(item, player, m = MODEL) {
  const R = m.repeat;
  const p =
    R.base +
    R.lagPenaltyPerStep * Math.max(0, (item.lag ?? 0) - R.lagPenaltyFrom) +
    R.skill * ((player.skill ?? m.skill.mean) - m.skill.mean);
  return clamp(p, R.min, R.max);
}

/** p(timeout), the first thing decided for any item. */
export function timeoutProbability(player, m = MODEL) {
  return m.timeout.base + m.timeout.perYearFrom20 * Math.max(0, player.age - TIMEOUT_AGE_FROM);
}

/** The model's answer distribution for one item: { new, seen, lookalike, timeout }. */
export function answerDistribution(item, player, m = MODEL) {
  const t = timeoutProbability(player, m);
  const answered = 1 - t;
  let dist;
  if (item.type === 'lure') {
    const p = lureProbability(item, player, m);
    const o = m.lure.otherAnswers;
    dist = { lookalike: p, seen: (1 - p) * o.seen, new: (1 - p) * o.new };
  } else if (item.type === 'repeat') {
    const p = repeatProbability(item, player, m);
    const o = m.repeat.otherAnswers;
    dist = { seen: p, lookalike: (1 - p) * o.lookalike, new: (1 - p) * o.new };
  } else {
    const { seen, lookalike } = m.new;
    dist = { seen, lookalike, new: 1 - seen - lookalike };
  }
  return {
    new: dist.new * answered,
    seen: dist.seen * answered,
    lookalike: dist.lookalike * answered,
    timeout: t,
  };
}

/**
 * One simulated answer. player = { age, skill (0..1, mean 0.5), playNumber, sleptUnder6h,
 * stress, exercised } -> { response: 'new'|'seen'|'lookalike'|null, rtMs: number|null }
 */
export function simulateAnswer(rng, item, player, m = MODEL) {
  if (rng.next() < timeoutProbability(player, m)) return { response: null, rtMs: null };
  let response;
  if (item.type === 'lure') {
    const o = m.lure.otherAnswers;
    if (rng.next() < lureProbability(item, player, m)) response = 'lookalike';
    else response = rng.next() < o.seen / (o.seen + o.new) ? 'seen' : 'new';
  } else if (item.type === 'repeat') {
    const o = m.repeat.otherAnswers;
    if (rng.next() < repeatProbability(item, player, m)) response = 'seen';
    else response = rng.next() < o.lookalike / (o.lookalike + o.new) ? 'lookalike' : 'new';
  } else {
    const u = rng.next();
    response = u < m.new.seen ? 'seen' : u < m.new.seen + m.new.lookalike ? 'lookalike' : 'new';
  }
  const rt = m.rt;
  const rtMs = Math.round(
    rt.baseMs +
      rt.perYearFrom20Ms * (player.age - TIMEOUT_AGE_FROM) +
      rt.uniformSpreadMs * rng.next()
  );
  return { response, rtMs };
}

/** Plays one built level: answers (with onsets) and the level result. */
export function simulateLevel(rng, items, level, player, m = MODEL) {
  let onset = 0;
  const answers = items.map((item) => {
    const a = simulateAnswer(rng, item, player, m);
    const answer = {
      response: a.response,
      rtMs: a.rtMs,
      onsetMs: onset,
      input: a.response === null ? null : 'key',
    };
    onset += (a.rtMs ?? level.timeLimit) + 500;
    return answer;
  });
  return { answers, result: levelResult(items, answers, level) };
}

/**
 * A whole simulated run with buildLevel streams: levels in order, stopping after the first
 * failed level (played to the end) unless stopOnFail is false.
 * -> { levels: [{ levelNumber, passed, slips, items, answers, result }], score }
 */
export function simulateRun(seed, player, levels, { stopOnFail = true } = {}) {
  const runSeed = seed >>> 0;
  const rng = createRng((levelSeed(runSeed, 0) ^ 0x5bd1e995) >>> 0);
  const history = [];
  const out = [];
  let score = 0;
  let clear = true;
  for (const level of levels) {
    const { items } = buildLevel({ runSeed, level, history });
    const { answers, result } = simulateLevel(rng, items, level, player);
    out.push({
      levelNumber: level.levelNumber,
      passed: result.passed,
      slips: result.slips,
      items,
      answers,
      result,
    });
    for (const it of items) history.push(it.code);
    if (result.passed && clear) score = level.levelNumber;
    else clear = false;
    if (!result.passed && stopOnFail) break;
  }
  return { levels: out, score };
}

/**
 * The exact probability of passing (slips <= maxErrors) one built level, by summing the slip
 * distribution over items (Poisson-binomial).
 */
export function passProbability(items, level, player, m = MODEL) {
  let dist = [1];
  for (const item of items) {
    const d = answerDistribution(item, player, m);
    const expected = item.type === 'lure' ? 'lookalike' : item.type === 'repeat' ? 'seen' : 'new';
    const slip = 1 - d[expected];
    const next = new Array(dist.length + 1).fill(0);
    dist.forEach((p, k) => {
      next[k] += p * (1 - slip);
      next[k + 1] += p * slip;
    });
    dist = next;
  }
  return dist.slice(0, level.maxErrors + 1).reduce((a, b) => a + b, 0);
}
