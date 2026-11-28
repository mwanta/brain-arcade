import { createRng } from '../drift/random.js';

export const GAME_NAME = 'Matrix';
export const GRID_CELLS = 9; // 3x3 board

// One color per tile, so the pattern can be remembered by position or by color.
export const TILE_COLORS = [
  '#e03131', // red
  '#f08c00', // orange
  '#f6c90e', // yellow
  '#2f9e44', // green
  '#1098ad', // teal
  '#1c7ed6', // blue
  '#7048e8', // violet
  '#d6336c', // pink
  '#5c940d', // olive
];

export function readRules(level) {
  const rules = {
    sequenceLength: level.settings?.sequence_length,
    timeLimit: level.settings?.time_limit,
    maxErrors: level.settings?.max_errors ?? 0,
  };
  if (
    !Number.isInteger(rules.sequenceLength) ||
    rules.sequenceLength < 1 ||
    !Number.isInteger(rules.timeLimit) ||
    rules.timeLimit <= 0 ||
    !Number.isInteger(rules.maxErrors) ||
    rules.maxErrors < 0
  ) {
    throw new Error(`${GAME_NAME} level ${level.level_number} has invalid settings.`);
  }
  return rules;
}

export function prepareLevels(game) {
  if (game.name !== GAME_NAME || game.domain_name !== 'memory') {
    throw new Error(`${GAME_NAME} must belong to the memory domain.`);
  }
  const levels = [...game.levels].sort((a, b) => a.level_number - b.level_number);
  if (!levels.length) throw new Error(`${GAME_NAME} has no configured levels.`);
  levels.forEach((level, index) => {
    if (level.game_id !== game.game_id || level.level_number !== index + 1) {
      throw new Error(`${GAME_NAME} levels must belong to this game and start at level 1.`);
    }
    const rules = readRules(level);
    const previous = index ? readRules(levels[index - 1]).sequenceLength : 0;
    if (rules.sequenceLength <= previous) {
      throw new Error(`${GAME_NAME} levels need a longer sequence_length than the level before.`);
    }
  });
  return levels;
}

// The whole pattern for a game, made up front. Round n shows its first n tiles,
// so each round repeats the last one and adds one tile. The same tile never
// lights twice in a row, so every step is a visible change.
export function makeSequence(length, seed) {
  const rng = createRng(seed);
  const sequence = [];
  for (let i = 0; i < length; i++) {
    const previous = sequence[i - 1];
    const options = [...Array(GRID_CELLS).keys()].filter((cell) => cell !== previous);
    sequence.push(rng.pick(options));
  }
  return sequence;
}

// Long enough that nobody runs out: the game has no last round.
export const PATTERN_LENGTH = 500;

// Where the player is: the round's pattern length and the next tile to tap.
export function startRun() {
  return { length: 1, step: 0 };
}

// The game is endless. Outcomes:
//   'correct' right tile, the round goes on
//   'round'   round done, the next round adds a tile
//   'lost'    wrong tile; the game ends
export function tap(run, sequence, cell) {
  if (sequence[run.step] !== cell) return { run, outcome: 'lost' };
  if (run.step + 1 < run.length) return { run: { ...run, step: run.step + 1 }, outcome: 'correct' };
  return { run: { length: run.length + 1, step: 0 }, outcome: 'round' };
}

// The catalog's levels are milestones for the saved stats only: level k is
// passed by finishing the round whose length is its sequence_length. Returns
// the index of the level a round of this length belongs to, or -1 past the last.
export function levelForLength(rules, length) {
  return rules.findIndex((rule) => length <= rule.sequenceLength);
}

// Time to tap a round back: its level's time_limit, or the last level's after that.
export function timeLimitFor(rules, length) {
  const index = levelForLength(rules, length);
  return rules[index === -1 ? rules.length - 1 : index].timeLimit;
}

export function makeAttempt(level, { passed, startedAt, durationMs, errors }) {
  return {
    level_id: level.level_id,
    started_at: startedAt,
    passed,
    duration_ms: Math.max(0, Math.round(durationMs)),
    error_count: errors,
  };
}
