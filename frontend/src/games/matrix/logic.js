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

// How long each tile stays lit when a level has no flash_ms setting.
export const DEFAULT_FLASH_MS = 600;

export function readRules(level) {
  const rules = {
    sequenceLength: level.settings?.sequence_length,
    timeLimit: level.settings?.time_limit,
    maxErrors: level.settings?.max_errors ?? 0,
    flashMs: level.settings?.flash_ms ?? DEFAULT_FLASH_MS,
  };
  if (
    !Number.isInteger(rules.sequenceLength) ||
    rules.sequenceLength < 1 ||
    !Number.isInteger(rules.timeLimit) ||
    rules.timeLimit <= 0 ||
    !Number.isInteger(rules.maxErrors) ||
    rules.maxErrors < 0 ||
    !Number.isInteger(rules.flashMs) ||
    rules.flashMs <= 0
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
    readRules(level);
  });
  return levels;
}

// A level's pattern, made when the level starts. Round r shows its first r
// tiles, so each round repeats the last and adds one tile, up to the full
// pattern. Each level gets a new pattern.
// The same tile never lights twice in a row, so every step is a visible change.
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

// Tapping a round back. `shown` is the round's tiles and step the next one to
// tap. Outcomes:
//   'correct' right tile, more to go
//   'done'    right tile and the whole round is tapped back
//   'lost'    wrong tile; the game ends
export function tap(step, shown, cell) {
  if (shown[step] !== cell) return { step, outcome: 'lost' };
  if (step + 1 < shown.length) return { step: step + 1, outcome: 'correct' };
  return { step: step + 1, outcome: 'done' };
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
