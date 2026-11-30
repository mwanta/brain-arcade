// Catalog checks for Missing Piece: the game must be the right one, and each level's settings
// must describe a playable level.
import { ruleMix } from './rules.js';

export const GAME_NAME = 'Missing Piece';
export const DOMAIN_NAME = 'logical_reasoning';

const KEYS = [
  'time_limit',
  'max_errors',
  'trial_count',
  'rule_count',
  'rule_kinds',
  'option_count',
];

function invalid(level, key) {
  return new Error(`${GAME_NAME} level ${level.level_number} has invalid settings: ${key}`);
}

/**
 * One level's settings from GET /api/games/:id, checked and in camelCase.
 *
 * @param {{ level_id: number, level_number: number, settings: Record<string, number> }} level
 * @returns {{ levelId: number, levelNumber: number, timeLimit: number, maxErrors: number,
 *   trialCount: number, ruleCount: number, ruleKinds: number, optionCount: number,
 *   mix: string[] }}
 * @throws {Error} "Missing Piece level N has invalid settings: <key>" for the first bad key.
 */
export function readLevelRules(level) {
  const settings = level.settings ?? {};
  for (const key of KEYS) {
    if (!Number.isInteger(settings[key])) throw invalid(level, key);
  }
  const s = settings;
  if (s.time_limit <= 0) throw invalid(level, 'time_limit');
  if (s.trial_count < 1) throw invalid(level, 'trial_count');
  if (s.max_errors < 0 || s.max_errors >= s.trial_count) throw invalid(level, 'max_errors');
  if (s.rule_count < 1 || s.rule_count > 4) throw invalid(level, 'rule_count');
  if (s.rule_kinds < 1 || s.rule_kinds > 3) throw invalid(level, 'rule_kinds');
  if (s.option_count !== 4 && s.option_count !== 8) throw invalid(level, 'option_count');
  let mix;
  try {
    mix = ruleMix(s.rule_count, s.rule_kinds);
  } catch {
    throw invalid(level, 'rule_count');
  }
  return {
    levelId: level.level_id,
    levelNumber: level.level_number,
    timeLimit: s.time_limit,
    maxErrors: s.max_errors,
    trialCount: s.trial_count,
    ruleCount: s.rule_count,
    ruleKinds: s.rule_kinds,
    optionCount: s.option_count,
    mix,
  };
}

/**
 * Check the game and its levels, and return the level rules in level order.
 *
 * @param {{ game_id: number, name: string, domain_name: string, levels: object[] }} game
 * @returns {Array<ReturnType<typeof readLevelRules>>}
 */
export function prepareLevels(game) {
  if (game.name !== GAME_NAME || game.domain_name !== DOMAIN_NAME) {
    throw new Error(`${GAME_NAME} must be the game named "${GAME_NAME}" in ${DOMAIN_NAME}.`);
  }
  const levels = [...(game.levels ?? [])].sort((a, b) => a.level_number - b.level_number);
  if (!levels.length) throw new Error(`${GAME_NAME} has no configured levels.`);
  levels.forEach((level, index) => {
    if (level.game_id !== game.game_id || level.level_number !== index + 1) {
      throw new Error(`${GAME_NAME} levels must belong to this game and run 1 to N.`);
    }
  });
  return levels.map(readLevelRules);
}
