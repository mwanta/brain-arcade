import { createRng } from '../drift/random.js';
import { LAMPS } from './palette.js';

// Every setting comes from the catalog. A level with a missing or unusable value is a
// catalog error, so it fails loudly instead of guessing.
export function readRules(level) {
  const settings = level.settings ?? {};
  const rules = {
    timeLimit: settings.time_limit,
    maxErrors: settings.max_errors ?? 0,
    trialCount: settings.trial_count,
    lightCount: settings.light_count,
    decoyRatio: Number(settings.decoy_ratio),
  };
  if (
    !Number.isInteger(rules.timeLimit) ||
    rules.timeLimit <= 0 ||
    !Number.isInteger(rules.maxErrors) ||
    rules.maxErrors < 0 ||
    !Number.isInteger(rules.trialCount) ||
    rules.trialCount < LAMPS.length ||
    rules.maxErrors >= rules.trialCount ||
    !Number.isInteger(rules.lightCount) ||
    rules.lightCount < 2 ||
    !Number.isFinite(rules.decoyRatio) ||
    rules.decoyRatio < 0 ||
    rules.decoyRatio > 1
  ) {
    throw new Error(`Signal Lights level ${level.level_number} has invalid settings.`);
  }
  return rules;
}

export function prepareLevels(game) {
  if (game.name !== 'Signal Lights' || game.domain_name !== 'attention') {
    throw new Error('Signal Lights must belong to the attention domain.');
  }
  const levels = [...game.levels].sort((a, b) => a.level_number - b.level_number);
  if (!levels.length) throw new Error('Signal Lights has no configured levels.');
  levels.forEach((level, index) => {
    if (level.game_id !== game.game_id || level.level_number !== index + 1) {
      throw new Error('Signal Lights levels must belong to this game and start at level 1.');
    }
    readRules(level);
  });
  return levels;
}

/**
 * One level's rounds. Each round is a row of lights, one of them the target.
 *
 * - The three lamps are the answer equally often, shuffled, so always pressing one key fails.
 * - The target sits at a random position in the row.
 * - About `decoyRatio` of the other lights show a different signal from the target, each one of
 *   the other two at random; the rest match it. A fractional count is
 *   rounded up or down at random, so the level averages out to the catalog's ratio.
 *
 * @returns {{ lights: string[], target: number, answer: string }[]}
 */
export function makeTrials(rules, seed) {
  const rng = createRng(seed);
  const answers = rng.shuffle(
    Array.from({ length: rules.trialCount }, (_, i) => LAMPS[i % LAMPS.length])
  );
  const decoys = rules.lightCount - 1;
  const exact = decoys * rules.decoyRatio;
  return answers.map((answer) => {
    const otherLamps = LAMPS.filter((lamp) => lamp !== answer);
    const differentCount = Math.floor(exact) + (rng.chance(exact - Math.floor(exact)) ? 1 : 0);
    const others = rng.shuffle(
      Array.from({ length: decoys }, (_, i) => (i < differentCount ? rng.pick(otherLamps) : answer))
    );
    const target = rng.int(0, rules.lightCount - 1);
    const lights = [...others.slice(0, target), answer, ...others.slice(target)];
    return { lights, target, answer };
  });
}

// A late answer is one error even if the key happens to be correct.
export function judgeResponse(trial, answer, elapsed, timeLimit) {
  const timedOut = answer === null || elapsed >= timeLimit;
  return {
    correct: !timedOut && answer === trial.answer,
    timedOut,
    durationMs: Math.round(Math.max(0, Math.min(elapsed, timeLimit))),
  };
}

export function makeAttempt(level, responses, startedAt, aborted = false) {
  const rules = readRules(level);
  const errorCount = responses.filter((response) => !response.correct).length;
  return {
    level_id: level.level_id,
    started_at: startedAt,
    passed: !aborted && responses.length === rules.trialCount && errorCount <= rules.maxErrors,
    duration_ms: responses.reduce((sum, response) => sum + response.durationMs, 0),
    error_count: errorCount,
  };
}
