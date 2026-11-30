import { createRng } from '../drift/random.js';

// Ink is the CSS color a word is drawn in. The answer buttons also spell the color name, so
// no cue relies on color alone.
export const COLORS = [
  { name: 'red', label: 'Red', ink: '#c92a2a' },
  { name: 'blue', label: 'Blue', ink: '#1c7ed6' },
  { name: 'green', label: 'Green', ink: '#2f9e44' },
  { name: 'purple', label: 'Purple', ink: '#862e9c' },
];

// The rule shown above each word. 'ink' = the color it is drawn in; 'word' = what it spells.
export const RULE_TEXT = { ink: 'Tap the INK color', word: 'Tap the WORD' };

// Level settings come from level_setting (see seed.sql):
//   trial_count         words per level
//   time_limit          ms allowed for each answer
//   max_errors          mistakes allowed and still passing
//   switch_probability  chance the rule flips from one word to the next (0 to 1)
//   conflict_ratio      share of words whose ink and meaning disagree (0 to 1)
export function readRules(level) {
  const s = level.settings ?? {};
  const rules = {
    trialCount: s.trial_count,
    timeLimit: s.time_limit,
    maxErrors: s.max_errors ?? 0,
    switchProbability: s.switch_probability,
    conflictRatio: s.conflict_ratio,
  };
  const ratio = (v) => typeof v === 'number' && v >= 0 && v <= 1;
  if (
    !Number.isInteger(rules.trialCount) ||
    rules.trialCount < 2 ||
    !Number.isInteger(rules.timeLimit) ||
    rules.timeLimit <= 0 ||
    !Number.isInteger(rules.maxErrors) ||
    rules.maxErrors < 0 ||
    rules.maxErrors >= rules.trialCount ||
    !ratio(rules.switchProbability) ||
    !ratio(rules.conflictRatio)
  ) {
    throw new Error(`Flexibility level ${level.level_number} has invalid settings.`);
  }
  return rules;
}

export function prepareLevels(game) {
  if (game.name !== 'Flexibility' || game.domain_name !== 'cognitive_flexibility') {
    throw new Error('Flexibility must belong to the cognitive_flexibility domain.');
  }
  const levels = [...game.levels].sort((a, b) => a.level_number - b.level_number);
  if (!levels.length) throw new Error('Flexibility has no configured levels.');
  levels.forEach((level, index) => {
    if (level.game_id !== game.game_id || level.level_number !== index + 1) {
      throw new Error('Flexibility levels must belong to this game and start at level 1.');
    }
    readRules(level);
  });
  return levels;
}

// Every word of a level, reproducible from the seed. An exact share of words (conflict_ratio)
// have ink different from meaning; the rule flips between words with switch_probability.
export function makeTrials(rules, seed) {
  const { trialCount, switchProbability, conflictRatio } = rules;
  const rng = createRng(seed);
  const conflictCount = Math.round(trialCount * conflictRatio);
  const conflicts = rng.shuffle(Array.from({ length: trialCount }, (_, i) => i < conflictCount));
  let rule = rng.pick(['ink', 'word']);
  return conflicts.map((conflict, index) => {
    const switched = index > 0 && rng.chance(switchProbability);
    if (switched) rule = rule === 'ink' ? 'word' : 'ink';
    const word = rng.int(0, COLORS.length - 1);
    const others = COLORS.map((_, i) => i).filter((i) => i !== word);
    const ink = conflict ? rng.pick(others) : word;
    return { index, rule, switched, conflict, word, ink, answer: rule === 'ink' ? ink : word };
  });
}

// One answer (a color index, or null for none). A late answer is an error even if it is right.
export function judgeResponse(trial, answer, elapsed, timeLimit) {
  const timedOut = answer === null || elapsed >= timeLimit;
  return {
    correct: !timedOut && answer === trial.answer,
    timedOut,
    durationMs: Math.round(Math.max(0, Math.min(elapsed, timeLimit))),
  };
}

// The level_attempt payload. Only a finished level within the error allowance passes.
export function makeAttempt(level, responses, startedAt, aborted = false) {
  const rules = readRules(level);
  const errorCount = responses.filter((r) => !r.correct).length;
  return {
    level_id: level.level_id,
    started_at: startedAt,
    passed: !aborted && responses.length === rules.trialCount && errorCount <= rules.maxErrors,
    duration_ms: responses.reduce((sum, r) => sum + r.durationMs, 0),
    error_count: errorCount,
  };
}
