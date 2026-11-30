import { describe, expect, it } from '@jest/globals';
import { existsSync, readFileSync } from 'node:fs';
import { DOMAIN_NAME, GAME_NAME, prepareLevels, readLevelRules } from './settings.js';

// Spec section 1: level, time_limit, max_errors, trial_count, rule_count, rule_kinds, option_count.
const LEVEL_TABLE = [
  [1, 20000, 1, 3, 1, 1, 4],
  [2, 20000, 1, 3, 1, 2, 4],
  [3, 25000, 1, 3, 2, 1, 8],
  [4, 30000, 1, 3, 2, 2, 8],
  [5, 30000, 1, 3, 2, 3, 8],
  [6, 35000, 1, 3, 3, 1, 8],
  [7, 40000, 1, 3, 3, 2, 8],
  [8, 40000, 1, 3, 3, 3, 8],
  [9, 45000, 1, 3, 4, 2, 8],
  [10, 45000, 1, 3, 4, 3, 8],
];

const apiLevel = ([n, time, errors, trials, rules, kinds, options]) => ({
  level_id: 26 + n,
  game_id: 5,
  level_number: n,
  settings: {
    time_limit: time,
    max_errors: errors,
    trial_count: trials,
    rule_count: rules,
    rule_kinds: kinds,
    option_count: options,
  },
});
const level = apiLevel(LEVEL_TABLE[4]);
const game = {
  game_id: 5,
  name: 'Missing Piece',
  domain_name: 'logical_reasoning',
  levels: LEVEL_TABLE.map(apiLevel).reverse(),
};

describe('readLevelRules', () => {
  it('reads a level into camelCase with its rule mix', () => {
    expect(readLevelRules(level)).toEqual({
      levelId: 31,
      levelNumber: 5,
      timeLimit: 30000,
      maxErrors: 1,
      trialCount: 3,
      ruleCount: 2,
      ruleKinds: 3,
      optionCount: 8,
      mix: ['arithmetic', 'distribution'],
    });
  });

  it.each([
    ['time_limit', '30000'],
    ['time_limit', 0],
    ['time_limit', 1.5],
    ['max_errors', null],
    ['max_errors', -1],
    ['max_errors', 3],
    ['trial_count', undefined],
    ['trial_count', 0],
    ['rule_count', 0],
    ['rule_count', 5],
    ['rule_count', 2.5],
    ['rule_kinds', 0],
    ['rule_kinds', 4],
    ['option_count', 6],
    ['option_count', 16],
    ['option_count', '8'],
  ])('rejects %s = %p', (key, value) => {
    const bad = { ...level, settings: { ...level.settings, [key]: value } };
    expect(() => readLevelRules(bad)).toThrow(`Missing Piece level 5 has invalid settings: ${key}`);
  });

  it('rejects max_errors that would let every puzzle be wrong', () => {
    const bad = { ...level, settings: { ...level.settings, max_errors: 3, trial_count: 3 } };
    expect(() => readLevelRules(bad)).toThrow('invalid settings: max_errors');
  });

  it('rejects a level with no settings', () => {
    expect(() => readLevelRules({ level_id: 1, level_number: 1 })).toThrow(
      'invalid settings: time_limit'
    );
  });
});

describe('prepareLevels', () => {
  it('checks the game, sorts the levels and returns their rules', () => {
    expect(GAME_NAME).toBe('Missing Piece');
    expect(DOMAIN_NAME).toBe('logical_reasoning');
    const levels = prepareLevels(game);
    expect(levels.map((l) => l.levelNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(levels.map((l) => l.levelId)).toEqual([27, 28, 29, 30, 31, 32, 33, 34, 35, 36]);
  });

  it('rejects the wrong game or domain', () => {
    expect(() => prepareLevels({ ...game, name: 'Quick Match' })).toThrow('logical_reasoning');
    expect(() => prepareLevels({ ...game, domain_name: 'memory' })).toThrow('logical_reasoning');
  });

  it('rejects missing, foreign or gapped levels', () => {
    expect(() => prepareLevels({ ...game, levels: [] })).toThrow('no configured levels');
    const noFirst = game.levels.filter((l) => l.level_number !== 1);
    expect(() => prepareLevels({ ...game, levels: noFirst })).toThrow('run 1 to N');
    const gap = game.levels.filter((l) => l.level_number !== 4);
    expect(() => prepareLevels({ ...game, levels: gap })).toThrow('run 1 to N');
    const foreign = game.levels.map((l) => (l.level_number === 3 ? { ...l, game_id: 9 } : l));
    expect(() => prepareLevels({ ...game, levels: foreign })).toThrow('belong to this game');
  });

  it('passes on the first invalid level', () => {
    const broken = game.levels.map((l) =>
      l.level_number === 7 ? { ...l, settings: { ...l.settings, option_count: 5 } } : l
    );
    expect(() => prepareLevels({ ...game, levels: broken })).toThrow(
      'Missing Piece level 7 has invalid settings: option_count'
    );
  });
});

describe('seed.sql', () => {
  const read = (name) =>
    readFileSync(new URL(`../../../../backend/database/${name}`, import.meta.url), 'utf8').replace(
      /\r\n/g,
      '\n'
    );
  const block = (sql) => {
    const start = sql.indexOf('-- BEGIN Missing Piece level table');
    const end = sql.indexOf('-- END Missing Piece level table');
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    return sql.slice(start, end + '-- END Missing Piece level table'.length);
  };
  const seed = read('seed.sql');

  it('seeds exactly the level table from the spec', () => {
    const rows = [...block(seed).matchAll(/ROW\(([^)]*)\)/g)].map((m) =>
      m[1].split(',').map((v) => Number(v.trim()))
    );
    expect(rows).toEqual(LEVEL_TABLE);
    expect(block(seed)).toContain(
      ') AS t (level_number, time_limit, max_errors, trial_count, rule_count, rule_kinds, option_count)'
    );
  });

  it('seeds settings that the game accepts', () => {
    const levels = prepareLevels(game);
    expect(levels.map((l) => l.mix.length)).toEqual(LEVEL_TABLE.map((row) => row[4]));
  });

  it('seeds the game, domain, levels and setting types with the spec IDs', () => {
    expect(seed).toMatch(/\(5,\s*'logical_reasoning'/);
    expect(seed).toMatch(/\(5,\s*5,\s*'Missing Piece'/);
    expect(seed).toMatch(/\(11,\s*'rule_count',\s*'rules'/);
    expect(seed).toMatch(/\(12,\s*'rule_kinds',\s*'kinds'/);
    expect(seed).toMatch(/\(13,\s*'option_count',\s*'options'/);
    for (let n = 1; n <= 10; n++) expect(seed).toMatch(new RegExp(`\\(${26 + n}, 5, ${n}\\)`));
  });

  it('keeps the upgrade script table identical to the seed', () => {
    const catalog = new URL(
      '../../../../backend/database/missing_piece_catalog.sql',
      import.meta.url
    );
    if (!existsSync(catalog)) return;
    expect(block(read('missing_piece_catalog.sql'))).toBe(block(seed));
  });
});
