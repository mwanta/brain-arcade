import { describe, expect, it } from '@jest/globals';
import { ATTRIBUTES, DOMAINS, cellKey, sameCell } from './attributes.js';
import {
  GENERATED_DISTRIBUTIONS,
  GENERATED_PROGRESSIONS,
  MAX_TRIES,
  answerIsCommonest,
  answerIsRarest,
  frequencyGivesAway,
  generateLevelPuzzles,
  generatePracticePuzzle,
  generatePuzzle,
  generatePuzzleWithStats,
  gridFromRules,
  gridIsSound,
  isLoneRule,
  levelAssignments,
  puzzleSeed,
  splitLeans,
} from './generator.js';
import { explainRules } from './rules.js';
import { consistentOptions, readsOneWay, solvePuzzle } from './solver.js';
import { readLevelRules } from './settings.js';

// The catalog levels (spec section 1).
const TABLE = [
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
const LEVELS = TABLE.map(([n, time, errors, trials, rules, kinds, options]) =>
  readLevelRules({
    level_id: 26 + n,
    level_number: n,
    settings: {
      time_limit: time,
      max_errors: errors,
      trial_count: trials,
      rule_count: rules,
      rule_kinds: kinds,
      option_count: options,
    },
  })
);

// An independent check of the rows (and columns) of a full grid. It shares no code with the
// solver: each family is tested on three complete lines rather than used to predict.
const CHECK_STEPS = [1, -1, 2, -2];
function fittingFamilies(attribute, lines) {
  const step = (v, s) => (attribute === 'rotation' ? (((v + s) % 4) + 4) % 4 : v + s);
  const families = [];
  if (lines.every(([a, b, c]) => a === b && b === c)) families.push('constant');
  if (CHECK_STEPS.some((s) => lines.every(([a, b, c]) => b === step(a, s) && c === step(b, s)))) {
    families.push('progression');
  }
  const set = [...new Set(lines[0])].sort().join();
  if (
    new Set(lines[0]).size === 3 &&
    lines.every((line) => [...new Set(line)].sort().join() === set && new Set(line).size === 3)
  ) {
    families.push('distribution');
  }
  if (
    attribute === 'count' &&
    (lines.every(([a, b, c]) => c === a + b) || lines.every(([a, b, c]) => c === a - b))
  ) {
    families.push('arithmetic');
  }
  return families;
}
const linesFit = (attribute, lines) => fittingFamilies(attribute, lines).length > 0;
// The extended reading adds: the third line repeats the first or second, and sizes or shades
// add or subtract like counts.
function extendedFit(attribute, lines) {
  if (linesFit(attribute, lines)) return true;
  const [first, second, third] = lines;
  if ([first, second].some((line) => line.every((v, i) => v === third[i]))) return true;
  return (
    ['size', 'shade'].includes(attribute) &&
    (lines.every(([a, b, c]) => c === a + b) || lines.every(([a, b, c]) => c === a - b))
  );
}
const rowsOf = (v) => [v.slice(0, 3), v.slice(3, 6), v.slice(6, 9)];
const columnsOf = (v) => [0, 1, 2].map((c) => [v[c], v[c + 3], v[c + 6]]);

/** Every candidate cell (of all 1200) that makes every row of every attribute fit a rule. */
function bruteForce(puzzle) {
  const visible = puzzle.cells.slice(0, 8);
  const fits = (attribute, value, lines) =>
    linesFit(attribute, lines([...visible.map((c) => c[attribute]), value]));
  const rowOk = {};
  const columnOk = {};
  for (const attribute of ATTRIBUTES) {
    rowOk[attribute] = new Set(DOMAINS[attribute].filter((v) => fits(attribute, v, rowsOf)));
    columnOk[attribute] = new Set(DOMAINS[attribute].filter((v) => fits(attribute, v, columnsOf)));
  }
  const rowConsistent = [];
  const columnConsistent = [];
  for (const shape of DOMAINS.shape)
    for (const count of DOMAINS.count)
      for (const size of DOMAINS.size)
        for (const shade of DOMAINS.shade)
          for (const rotation of DOMAINS.rotation) {
            const candidate = { shape, count, size, shade, rotation };
            if (ATTRIBUTES.every((a) => rowOk[a].has(candidate[a]))) rowConsistent.push(candidate);
            // A column reading that differs from the answer in some attribute.
            const differs = ATTRIBUTES.some(
              (a) => candidate[a] !== puzzle.cells[8][a] && columnOk[a].has(candidate[a])
            );
            if (differs) columnConsistent.push(candidate);
          }
  return { rowConsistent, columnConsistent };
}

const RUNS = Array.from({ length: 40 }, (_, i) => i * 7919 + 3);
const BY_LEVEL = LEVELS.map((level) => RUNS.flatMap((seed) => generateLevelPuzzles(level, seed)));

describe('puzzle integrity', () => {
  it('has exactly one of the 1200 possible cells fit the rows, and no other column reading', () => {
    const problems = [];
    for (const puzzle of BY_LEVEL.flat()) {
      const { rowConsistent, columnConsistent } = bruteForce(puzzle);
      if (rowConsistent.length !== 1 || !sameCell(rowConsistent[0], puzzle.cells[8])) {
        problems.push(`${puzzle.id}: ${rowConsistent.length} cells fit the rows`);
      }
      if (columnConsistent.length) problems.push(`${puzzle.id}: columns read differently`);
    }
    expect(problems).toEqual([]);
  });

  it('is solved by the solver, and only the answer option is consistent', () => {
    for (const puzzle of BY_LEVEL.flat()) {
      expect(solvePuzzle(puzzle.cells.slice(0, 8))).toEqual({
        unique: true,
        answer: puzzle.cells[8],
      });
      expect(consistentOptions(puzzle)).toEqual([puzzle.answerIndex]);
    }
  });

  it('uses the level rule mix and only rules with fair near-misses', () => {
    LEVELS.forEach((level, i) => {
      for (const puzzle of BY_LEVEL[i]) {
        expect(puzzle.levelNumber).toBe(level.levelNumber);
        expect(puzzle.rules.map((r) => r.attribute)).toEqual(ATTRIBUTES);
        const kinds = puzzle.rules.map((r) => r.kind).filter((k) => k !== 'constant');
        expect(kinds.sort()).toEqual([...level.mix].sort());
        for (const rule of puzzle.rules) {
          expect(puzzle.cells.map((c) => c[rule.attribute])).toEqual(rule.values);
          if (rule.kind === 'progression') {
            expect(GENERATED_PROGRESSIONS[rule.attribute]).toContain(rule.step);
          }
          if (rule.kind === 'distribution') {
            expect(GENERATED_DISTRIBUTIONS).toContain(rule.attribute);
          }
        }
        expect(puzzle.explanation).toBe(explainRules(puzzle));
      }
    });
    expect(Object.keys(GENERATED_PROGRESSIONS)).toEqual(['count', 'shade', 'rotation']);
    expect(GENERATED_DISTRIBUTIONS).toEqual(['shape', 'count', 'shade', 'rotation']);
  });

  it('needs arithmetic on arithmetic levels and never repeats a visible cell with 2+ rules', () => {
    for (const puzzle of BY_LEVEL.flat()) {
      const rules = puzzle.rules.filter((r) => r.kind !== 'constant');
      if (rules.length >= 2) {
        expect(puzzle.cells.slice(0, 8).some((c) => sameCell(c, puzzle.cells[8]))).toBe(false);
      }
      const arithmetic = rules.find((r) => r.kind === 'arithmetic');
      if (arithmetic) {
        expect(fittingFamilies('count', rowsOf(arithmetic.values))).toEqual(['arithmetic']);
      }
    }
  });

  it('never lets counting features give the answer away (lone rules aside)', () => {
    LEVELS.forEach((level, i) => {
      for (const puzzle of BY_LEVEL[i]) {
        const plan = Object.fromEntries(puzzle.rules.map((r) => [r.attribute, r.kind]));
        // A lone rule balances this through its row 3 instead (FOUR_WAY_ROW_THREE).
        if (isLoneRule(plan, level.optionCount)) continue;
        const splits = ATTRIBUTES.map((attribute) => ({
          attribute,
          values: [...new Set(puzzle.options.map((o) => o[attribute]))],
        })).filter((split) => split.values.length > 1);
        expect(frequencyGivesAway(puzzle, splits)).toBe(false);
        const leans = splitLeans(puzzle, splits);
        if (leans.length >= 2) expect(new Set(leans).size).toBe(2);
        else expect(answerIsRarest(puzzle) || answerIsCommonest(puzzle)).toBe(false);
      }
    });
  });

  it('has one answer under the extended reading too (repeated lines, size and shade sums)', () => {
    const problems = [];
    for (const puzzle of BY_LEVEL.flat()) {
      const visible = puzzle.cells.slice(0, 8);
      // Values of each attribute that some extended family fits along the rows or columns.
      const fitting = ATTRIBUTES.map((attribute) =>
        DOMAINS[attribute].filter((value) => {
          const v = [...visible.map((c) => c[attribute]), value];
          return extendedFit(attribute, rowsOf(v)) || extendedFit(attribute, columnsOf(v));
        })
      );
      // Of the 1200 cells, only the answer fits; so no option can be defended either.
      const cells = fitting.reduce((n, values) => n * values.length, 1);
      if (
        cells !== 1 ||
        fitting.some((values, j) => values[0] !== puzzle.cells[8][ATTRIBUTES[j]])
      ) {
        problems.push(`${puzzle.id}: ${cells} cells`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('rejects a grid whose third column repeats its second (2 1 1 / 4 2 2 / 3 2 ?)', () => {
    const rule = (attribute, kind, values) => ({ attribute, kind, values });
    const rules = [
      rule('shape', 'constant', Array(9).fill(3)),
      rule('count', 'arithmetic', [2, 1, 1, 4, 2, 2, 3, 2, 1]),
      rule('size', 'constant', Array(9).fill(1)),
      rule('shade', 'constant', Array(9).fill(2)),
      rule('rotation', 'constant', Array(9).fill(0)),
    ];
    rules[1].op = 'sub';
    const cells = gridFromRules(rules);
    // Subtracting gives 1, the third column repeating the second gives 2.
    expect(solvePuzzle(cells.slice(0, 8)).unique).toBe(true);
    expect(readsOneWay(cells.slice(0, 8))).toBe(false);
    expect(gridIsSound(cells, rules)).toBe(false);
  });

  it('lays distributions out with no value twice on a line through the gap', () => {
    for (const puzzle of BY_LEVEL.flat()) {
      for (const rule of puzzle.rules.filter((r) => r.kind === 'distribution')) {
        const v = rule.values;
        expect(new Set(rowsOf(v).map((row) => row.join())).size).toBe(3);
        for (const [a, b] of [
          [2, 5],
          [0, 4],
          [1, 3],
        ]) {
          expect(v[a]).not.toBe(v[b]);
        }
      }
    }
  });
});

describe('generation', () => {
  it('is deterministic for a seed', () => {
    for (const level of LEVELS) {
      expect(generatePuzzle(level, 12345)).toEqual(generatePuzzle(level, 12345));
      expect(generateLevelPuzzles(level, 99)).toEqual(generateLevelPuzzles(level, 99));
      expect(generateLevelPuzzles(level, 99)).not.toEqual(generateLevelPuzzles(level, 100));
    }
  });

  it('makes the puzzles of a level different, with rules on different attributes', () => {
    LEVELS.forEach((level, i) => {
      const assignments = levelAssignments(level).length;
      for (let run = 0; run < RUNS.length; run++) {
        const puzzles = BY_LEVEL[i].slice(run * 3, run * 3 + 3);
        const grids = puzzles.map((p) => p.cells.map(cellKey).join('|'));
        expect(new Set(grids).size).toBe(3);
        const plans = puzzles.map((p) => p.rules.map((r) => r.kind).join());
        expect(new Set(plans).size).toBe(Math.min(3, assignments));
      }
    });
  });

  it('needs few tries on average and never gets close to the limit', () => {
    for (const level of LEVELS) {
      const attempts = Array.from(
        { length: 300 },
        (_, i) => generatePuzzleWithStats(level, puzzleSeed(i, level.levelNumber, 0)).attempts
      );
      const mean = attempts.reduce((a, b) => a + b, 0) / attempts.length;
      expect(mean).toBeLessThan(20);
      expect(Math.max(...attempts)).toBeLessThan(MAX_TRIES / 4);
    }
  });

  it('generates a whole ten-level run in under 300 ms', () => {
    LEVELS.forEach((level) => generateLevelPuzzles(level, 0)); // warm up
    const times = [1, 2, 3, 4, 5].map((seed) => {
      const start = performance.now();
      for (const level of LEVELS) generateLevelPuzzles(level, seed * 1000003);
      return performance.now() - start;
    });
    expect(Math.min(...times)).toBeLessThan(300);
    expect(Math.max(...times)).toBeLessThan(300);
  });

  it('puts the answer in every position equally often (within 3 sigma over 4000 seeds)', () => {
    for (const level of [LEVELS[0], LEVELS[5]]) {
      const n = level.optionCount;
      const seen = Array(n).fill(0);
      for (let seed = 0; seed < 4000; seed++) seen[generatePuzzle(level, seed).answerIndex]++;
      const expected = 4000 / n;
      const sigma = Math.sqrt(4000 * (1 / n) * (1 - 1 / n));
      for (const count of seen) expect(Math.abs(count - expected)).toBeLessThan(3 * sigma);
    }
  });

  it('makes endless, repeatable practice puzzles', () => {
    const level = LEVELS[3];
    const puzzles = Array.from({ length: 40 }, (_, i) => generatePracticePuzzle(level, 7, i));
    expect(new Set(puzzles.map((p) => p.cells.map(cellKey).join('|'))).size).toBe(40);
    expect(generatePracticePuzzle(level, 7, 39)).toEqual(puzzles[39]);
    expect(generatePracticePuzzle(level, 8, 0)).not.toEqual(puzzles[0]);
  });
});

describe('puzzleSeed', () => {
  it('mixes run, level and index into a uint31', () => {
    const seeds = new Set();
    for (let run = 0; run < 20; run++)
      for (let level = 1; level <= 10; level++)
        for (let index = 0; index < 3; index++) {
          const seed = puzzleSeed(run, level, index);
          expect(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 31).toBe(true);
          seeds.add(seed);
        }
    expect(seeds.size).toBe(600);
    expect(puzzleSeed(5, 3, 1)).toBe(puzzleSeed(5, 3, 1));
    expect(puzzleSeed(2 ** 32 - 1, 10, 2)).toBeLessThan(2 ** 31);
  });
});
