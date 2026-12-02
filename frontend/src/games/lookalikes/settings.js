/**
 * Lookalikes level settings: the catalog's game detail (GET /api/games/:id, levels with a
 * { settingName: value } map) -> validated camelCase level objects.
 */

export const GAME_NAME = 'Lookalikes';
export const DOMAIN_NAME = 'memory';

// snake_case catalog name -> camelCase field.
export const SETTING_KEYS = {
  trial_count: 'trialCount',
  repeat_count: 'repeatCount',
  lure_count: 'lureCount',
  lag_min: 'lagMin',
  lag_max: 'lagMax',
  lure_bin_min: 'lureBinMin',
  lure_bin_max: 'lureBinMax',
  close_lure_count: 'closeLureCount',
  family_count: 'familyCount',
  time_limit: 'timeLimit',
  max_errors: 'maxErrors',
};

// A constant copy of the spec's level table (section 1), for tests and the seed check. The game
// itself always reads the catalog.
const TABLE = [
  // L, trials, repeats, lures, lagMin, lagMax, binMin, binMax, close, families, ms, slips
  [1, 20, 4, 4, 2, 5, 5, 5, 4, 6, 4000, 3],
  [2, 20, 4, 4, 2, 6, 4, 5, 2, 6, 4000, 3],
  [3, 22, 4, 5, 3, 8, 4, 4, 5, 5, 3500, 3],
  [4, 22, 4, 5, 3, 9, 3, 4, 2, 5, 3500, 3],
  [5, 24, 5, 5, 4, 10, 3, 3, 5, 4, 3500, 3],
  [6, 24, 5, 5, 4, 12, 2, 3, 3, 4, 3500, 3],
  [7, 26, 5, 6, 5, 13, 2, 2, 6, 3, 3500, 3],
  [8, 26, 5, 6, 6, 15, 1, 2, 3, 3, 3500, 3],
  [9, 28, 6, 6, 6, 16, 1, 2, 4, 2, 3500, 3],
  [10, 28, 6, 6, 7, 18, 1, 1, 6, 2, 3500, 3],
];

export const LEVELS = Object.freeze(
  TABLE.map(([levelNumber, trialCount, repeatCount, lureCount, lagMin, lagMax, ...rest]) => {
    const [lureBinMin, lureBinMax, closeLureCount, familyCount, timeLimit, maxErrors] = rest;
    return Object.freeze({
      levelId: null,
      levelNumber,
      trialCount,
      repeatCount,
      lureCount,
      lagMin,
      lagMax,
      lureBinMin,
      lureBinMax,
      closeLureCount,
      familyCount,
      timeLimit,
      maxErrors,
    });
  })
);

// The one new idea each level's intro card names (section 1).
export const LEVEL_IDEAS = {
  1: 'Three parts change',
  2: 'Two-part changes',
  3: 'Longer gaps',
  4: 'One big part changes',
  5: 'More of the same kind',
  6: 'Small-part swaps',
  7: 'Even more alike',
  8: 'Tiny tweaks',
  9: 'Only two kinds',
  10: 'All tweaks, longest gaps',
};

// Which setting each level's headline idea is about, so levelChanges() lists only the others.
const IDEA_KINDS = {
  2: ['bin'],
  3: ['lag'],
  4: ['bin'],
  5: ['family'],
  6: ['bin'],
  7: ['bin'],
  8: ['bin'],
  9: ['family'],
  10: ['bin', 'lag'],
};

const BIN_NAMES = {
  5: 'three-part changes',
  4: 'two-part changes',
  3: 'one big part',
  2: 'one small part',
  1: 'tiny tweaks',
};

/**
 * The other settings that change from `prev` to `level`, as short phrases for the intro card
 * (the headline idea, LEVEL_IDEAS, is left out). [] for the first level.
 *
 * @param {object | null | undefined} prev The previous parsed level, or nothing for level 1.
 * @param {object} level The parsed level about to start.
 * @returns {string[]}
 */
export function levelChanges(prev, level) {
  if (!prev || !level) return [];
  const main = new Set(IDEA_KINDS[level.levelNumber] ?? []);
  const out = [];
  if (!main.has('bin')) {
    if (level.lureBinMin < prev.lureBinMin)
      out.push(`closest lookalikes: ${BIN_NAMES[level.lureBinMin]}`);
    else if (level.lureBinMax < prev.lureBinMax) out.push(`no more ${BIN_NAMES[prev.lureBinMax]}`);
    else if (level.lureBinMin === prev.lureBinMin && level.closeLureCount > prev.closeLureCount)
      out.push(`more ${BIN_NAMES[level.lureBinMin]}`);
  }
  if (!main.has('lag') && level.lagMax > prev.lagMax)
    out.push(`up to ${level.lagMax} creatures between twins`);
  if (!main.has('family') && level.familyCount < prev.familyCount)
    out.push(`${level.familyCount} kinds of creature`);
  if (level.trialCount > prev.trialCount) out.push(`${level.trialCount} creatures`);
  if (level.timeLimit < prev.timeLimit)
    out.push(`${(level.timeLimit / 1000).toFixed(1)} s per creature`);
  if (level.maxErrors < prev.maxErrors) out.push(`${level.maxErrors} slips allowed`);
  return out;
}

function fail(levelNumber, key, problem) {
  throw new Error(`Lookalikes level ${levelNumber}: setting "${key}" ${problem}`);
}

/**
 * One catalog level -> { levelId, levelNumber, trialCount, ..., maxErrors }.
 * Throws naming the setting that is missing or inconsistent.
 */
export function parseLevel(level) {
  const raw = level?.settings ?? {};
  const n = level?.level_number;
  const out = { levelId: level?.level_id ?? null, levelNumber: n };
  for (const [key, field] of Object.entries(SETTING_KEYS)) {
    const value = raw[key];
    if (value === undefined || value === null || value === '' || !Number.isInteger(Number(value))) {
      fail(n, key, 'is missing or not a whole number');
    }
    out[field] = Number(value);
  }
  const s = out;
  if (s.trialCount < 1 || s.trialCount > 100) fail(n, 'trial_count', 'must be 1-100');
  if (s.repeatCount < 0) fail(n, 'repeat_count', 'must be >= 0');
  if (s.lureCount < 0) fail(n, 'lure_count', 'must be >= 0');
  if (s.trialCount - 2 * (s.repeatCount + s.lureCount) < 0) {
    fail(n, 'trial_count', 'is too small for its repeats and lures');
  }
  if (s.lagMin < 2) fail(n, 'lag_min', 'must be >= 2');
  if (s.lagMax < s.lagMin) fail(n, 'lag_max', 'must be >= lag_min');
  for (const key of ['lure_bin_min', 'lure_bin_max']) {
    const v = s[SETTING_KEYS[key]];
    if (v < 1 || v > 5) fail(n, key, 'must be 1-5');
  }
  if (s.lureBinMin > s.lureBinMax) fail(n, 'lure_bin_min', 'must be <= lure_bin_max');
  if (s.closeLureCount < 0 || s.closeLureCount > s.lureCount) {
    fail(n, 'close_lure_count', 'must be between 0 and lure_count');
  }
  if (s.familyCount < 1 || s.familyCount > 8) fail(n, 'family_count', 'must be 1-8');
  if (s.timeLimit <= 0) fail(n, 'time_limit', 'must be > 0');
  if (s.maxErrors < 0 || s.maxErrors >= s.trialCount) fail(n, 'max_errors', 'out of range');
  return out;
}

/**
 * The game detail -> its levels, parsed and sorted by level number (which must run 1..n).
 */
export function prepareLevels(game) {
  if (!game || game.name !== GAME_NAME) throw new Error('This is not the Lookalikes game.');
  const levels = [...(game.levels ?? [])].sort((a, b) => a.level_number - b.level_number);
  if (!levels.length) throw new Error('Lookalikes has no configured levels.');
  return levels.map((level, i) => {
    if (level.level_number !== i + 1 || (level.game_id != null && level.game_id !== game.game_id)) {
      throw new Error('Lookalikes levels must belong to this game and run 1, 2, 3 ...');
    }
    return parseLevel(level);
  });
}

/** Finds the Lookalikes game in the GET /api/games list (by name, never by id). */
export function findGame(games) {
  return (games ?? []).find((g) => g.name === GAME_NAME) ?? null;
}
