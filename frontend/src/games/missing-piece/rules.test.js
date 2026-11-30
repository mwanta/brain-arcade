import { describe, expect, it } from '@jest/globals';
import { createRng } from '../drift/random.js';
import { ATTRIBUTES, DOMAINS, valueWord } from './attributes.js';
import {
  ARITHMETIC_PAIRS,
  DISTRIBUTION_LAYOUTS,
  DISTRIBUTION_WEIGHTS,
  FOUR_WAY_ROW_THREE,
  PROGRESSION_STEPS,
  RULE_ATTRIBUTES,
  arithmeticNearMisses,
  explainMistake,
  explainRules,
  joinWords,
  progressionNearMisses,
  progressionStarts,
  ruleLines,
  ruleMix,
  sampleRule,
  stepValue,
  usableSteps,
} from './rules.js';

const P = 'progression';
const D = 'distribution';
const A = 'arithmetic';

const rows = (values) => [values.slice(0, 3), values.slice(3, 6), values.slice(6, 9)];
const columns = (values) => [0, 1, 2].map((c) => [values[c], values[c + 3], values[c + 6]]);
// The other cells on each line through the gap (cell 8): row, column, diagonal, anti-diagonal.
const THROUGH_GAP = [
  [6, 7],
  [2, 5],
  [0, 4],
  [1, 3],
];

// A puzzle with only the fields explainRules and explainMistake read.
function puzzleWith(rules, answer = {}, options = []) {
  const byAttribute = Object.fromEntries(rules.map((r) => [r.attribute, r]));
  const full = ATTRIBUTES.map(
    (attribute) =>
      byAttribute[attribute] ?? { attribute, kind: 'constant', values: Array(9).fill(0) }
  );
  const cells = Array(9).fill({ shape: 0, count: 1, size: 0, shade: 0, rotation: 0 });
  cells[8] = { ...cells[8], ...answer };
  return { rules: full, cells, options };
}

describe('ruleMix', () => {
  it('takes the first rule_count kinds of the sequence for rule_kinds', () => {
    const table = [
      [1, 1, [P]],
      [1, 2, [D]],
      [2, 1, [P, P]],
      [2, 2, [D, P]],
      [2, 3, [A, D]],
      [3, 1, [P, P, P]],
      [3, 2, [D, P, D]],
      [3, 3, [A, D, P]],
      [4, 2, [D, P, D, P]],
      [4, 3, [A, D, P, D]],
      [4, 1, [P, P, P, P]],
    ];
    for (const [count, kinds, mix] of table) expect(ruleMix(count, kinds)).toEqual(mix);
  });

  it.each([
    [0, 1],
    [5, 1],
    [2, 0],
    [2, 4],
    [1.5, 2],
    ['2', 2],
  ])('throws for an impossible mix (%p rules, kinds %p)', (count, kinds) => {
    expect(() => ruleMix(count, kinds)).toThrow('No rule mix');
  });
});

describe('sampleRule', () => {
  const seeds = Array.from({ length: 150 }, (_, i) => i + 1);

  it('keeps every value in its domain', () => {
    for (const kind of ['constant', P, D, A]) {
      for (const attribute of RULE_ATTRIBUTES[kind]) {
        for (const seed of seeds.slice(0, 40)) {
          const rule = sampleRule(kind, attribute, createRng(seed));
          expect(rule).toMatchObject({ attribute, kind });
          expect(rule.values).toHaveLength(9);
          expect(rule.values.every((v) => DOMAINS[attribute].includes(v))).toBe(true);
        }
      }
    }
  });

  it('makes constants one value across the grid', () => {
    for (const seed of seeds) {
      const { values } = sampleRule('constant', 'shape', createRng(seed));
      expect(new Set(values).size).toBe(1);
    }
  });

  it('makes progressions v, v+s, v+2s with the same step in every row', () => {
    for (const attribute of RULE_ATTRIBUTES.progression) {
      for (const seed of seeds) {
        const rule = sampleRule(P, attribute, createRng(seed));
        expect(PROGRESSION_STEPS[attribute]).toContain(rule.step);
        for (const [a, b, c] of rows(rule.values)) {
          expect(b).toBe(stepValue(attribute, a, rule.step));
          expect(c).toBe(stepValue(attribute, b, rule.step));
        }
        // Rows 1 and 2 start at different values whenever the domain allows it.
        if (progressionStarts(attribute, rule.step).length > 1) {
          expect(rule.values[0]).not.toBe(rule.values[3]);
        }
      }
    }
    expect(() => sampleRule(P, 'shape', createRng(1))).toThrow('cannot act on shape');
  });

  it('wraps rotation progressions around the four directions', () => {
    // A wrap is a neighbour pair like left -> up (3 -> 0) on a clockwise step.
    const wrapped = seeds
      .map((seed) => sampleRule(P, 'rotation', createRng(seed)))
      .some(({ step, values }) =>
        rows(values).some(([a, b, c]) => b - a !== step || c - b !== step)
      );
    expect(wrapped).toBe(true);
  });

  it('makes distributions three different orders of the same three values', () => {
    for (const attribute of RULE_ATTRIBUTES.distribution) {
      for (const seed of seeds) {
        const { values } = sampleRule(D, attribute, createRng(seed));
        const set = [...new Set(values)].sort();
        expect(set).toHaveLength(3);
        for (const line of rows(values)) expect([...line].sort()).toEqual(set);
        expect(new Set(rows(values).map((row) => row.join())).size).toBe(3);
        // No line through the gap shows a value twice, so carrying a line on finds nothing.
        for (const [a, b] of THROUGH_GAP) expect(values[a]).not.toBe(values[b]);
        // So the columns are never a Latin square and do not read as a distribution.
        expect(columns(values).every((column) => new Set(column).size === 3)).toBe(false);
      }
    }
  });

  it('lists every layout that meets those conditions', () => {
    // Symbols: 0 is the answer's value, 1 and 2 start row 3.
    const orders = [
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 0, 1],
      [2, 1, 0],
    ];
    const expected = [];
    for (const first of orders) {
      for (const second of orders) {
        const v = [...first, ...second, 1, 2, 0];
        const differentRows = new Set([first.join(), second.join(), '1,2,0']).size === 3;
        const clear = THROUGH_GAP.every(([a, b]) => v[a] !== v[b]);
        const columnsRead = [0, 1].every((c) => new Set([v[c], v[c + 3], v[c + 6]]).size === 3);
        if (differentRows && clear && !columnsRead) expected.push(v.join(''));
      }
    }
    expect(expected).toHaveLength(8);
    expect(DISTRIBUTION_LAYOUTS.map((layout) => layout.join('')).sort()).toEqual(expected.sort());
  });

  it("puts the answer's value in each cell of rows 1-2 a third of the time", () => {
    const total = DISTRIBUTION_WEIGHTS.reduce((a, b) => a + b, 0);
    for (let cell = 0; cell < 9; cell++) {
      const share =
        DISTRIBUTION_LAYOUTS.reduce(
          (sum, layout, i) => sum + (layout[cell] === 0 ? DISTRIBUTION_WEIGHTS[i] : 0),
          0
        ) / total;
      expect(share).toBeCloseTo(cell < 6 ? 1 / 3 : cell === 8 ? 1 : 0, 10);
    }
    // Sampled: layouts come up at their weights, and answers are spread over the values.
    const draws = 6000;
    const seen = Array(9).fill(0);
    const layouts = new Map();
    const answers = new Map();
    for (let seed = 0; seed < draws; seed++) {
      const { values } = sampleRule(D, 'shape', createRng(seed));
      values.forEach((v, i) => v === values[8] && seen[i]++);
      const symbols = [values[8], values[6], values[7]];
      const layout = values.map((v) => symbols.indexOf(v)).join('');
      layouts.set(layout, (layouts.get(layout) ?? 0) + 1);
      answers.set(values[8], (answers.get(values[8]) ?? 0) + 1);
    }
    const within = (n, p) => Math.abs(n - draws * p) < 3 * Math.sqrt(draws * p * (1 - p));
    for (let cell = 0; cell < 6; cell++) expect(within(seen[cell], 1 / 3)).toBe(true);
    expect(seen[6] + seen[7]).toBe(0);
    DISTRIBUTION_LAYOUTS.forEach((layout, i) => {
      expect(within(layouts.get(layout.join('')) ?? 0, DISTRIBUTION_WEIGHTS[i] / total)).toBe(true);
    });
    for (const value of DOMAINS.shape) expect(within(answers.get(value) ?? 0, 1 / 5)).toBe(true);
  });

  it('makes arithmetic count rows with one operation and results in 1-4', () => {
    const ops = new Set();
    for (const seed of seeds) {
      const rule = sampleRule(A, 'count', createRng(seed));
      ops.add(rule.op);
      for (const [a, b, c] of rows(rule.values)) {
        expect(c).toBe(rule.op === 'add' ? a + b : a - b);
        expect(c).toBeGreaterThanOrEqual(1);
        expect(c).toBeLessThanOrEqual(4);
      }
    }
    expect(ops).toEqual(new Set(['add', 'sub']));
    expect(() => sampleRule(A, 'shade', createRng(1))).toThrow('cannot act on shade');
    for (const op of ['add', 'sub']) {
      for (const [a, b] of ARITHMETIC_PAIRS[op]) {
        const result = op === 'add' ? a + b : a - b;
        expect(result >= 1 && result <= 4).toBe(true);
      }
    }
  });

  it('is deterministic for a seed', () => {
    expect(sampleRule(D, 'shape', createRng(9))).toEqual(sampleRule(D, 'shape', createRng(9)));
  });
});

describe('near-misses', () => {
  it('pairs up symmetrically, so an answer and its near-miss could swap roles', () => {
    for (const attribute of RULE_ATTRIBUTES.progression) {
      for (const step of PROGRESSION_STEPS[attribute]) {
        const answers = progressionStarts(attribute, step).map((s) =>
          stepValue(attribute, s, 2 * step)
        );
        for (const answer of answers) {
          for (const miss of progressionNearMisses(attribute, step, answer)) {
            expect(answers).toContain(miss);
            expect(progressionNearMisses(attribute, step, miss)).toContain(answer);
            expect([
              stepValue(attribute, answer, step),
              stepValue(attribute, answer, -step),
            ]).toContain(miss);
          }
        }
      }
    }
  });

  it('has none for progressions that must span the whole domain', () => {
    expect(usableSteps('size')).toEqual([]);
    expect(usableSteps('shade')).toEqual([1, -1]);
    expect(usableSteps('count')).toEqual([1, -1]);
    expect(usableSteps('rotation')).toEqual([1, -1]);
    expect(progressionNearMisses('shade', 2, 4)).toEqual([]);
  });

  it('keeps answers as likely as the near-miss weights when row 3 is balanced for four ways', () => {
    for (const table of Object.values(FOUR_WAY_ROW_THREE)) {
      for (const chances of Object.values(table)) {
        expect(chances.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
        for (const p of chances) expect(p).toBeGreaterThanOrEqual(0);
      }
    }
    const draws = 12000;
    for (const attribute of Object.keys(FOUR_WAY_ROW_THREE)) {
      for (const step of usableSteps(attribute)) {
        const starts = progressionStarts(attribute, step);
        const weights = starts.map(
          (s) => progressionNearMisses(attribute, step, stepValue(attribute, s, 2 * step)).length
        );
        const total = weights.reduce((a, b) => a + b, 0);
        const third = new Map();
        for (let seed = 0; seed < draws; seed++) {
          const rule = sampleRule(P, attribute, createRng(seed), { steps: [step], fourWay: true });
          third.set(rule.values[6], (third.get(rule.values[6]) ?? 0) + 1);
          expect(rule.values[0]).not.toBe(rule.values[3]);
        }
        starts.forEach((start, i) => {
          const p = weights[i] / total;
          const n = third.get(start) ?? 0;
          expect(Math.abs(n - draws * p)).toBeLessThan(3 * Math.sqrt(draws * p * (1 - p)));
        });
      }
    }
  });

  it('offers one more or one fewer for arithmetic', () => {
    expect(arithmeticNearMisses(1)).toEqual([2]);
    expect(arithmeticNearMisses(3)).toEqual([2, 4]);
    expect(arithmeticNearMisses(4)).toEqual([3]);
  });
});

describe('explanations', () => {
  const countUp = { attribute: 'count', kind: P, step: 1, values: [1, 2, 3, 2, 3, 4, 1, 2, 3] };
  const shapes = { attribute: 'shape', kind: D, values: [0, 2, 4, 2, 4, 0, 4, 0, 2] };

  it('describes the rules in one sentence', () => {
    expect(explainRules(puzzleWith([shapes, countUp]))).toBe(
      'Across each row: one more shape each step, and each row has a triangle, a dome and a house.'
    );
    expect(
      explainRules(
        puzzleWith([{ attribute: 'shade', kind: P, step: -1, values: Array(9).fill(0) }])
      )
    ).toBe('Across each row: one shade lighter each step.');
    expect(
      explainRules(
        puzzleWith([{ attribute: 'rotation', kind: P, step: 1, values: Array(9).fill(0) }])
      )
    ).toBe('Across each row: a quarter turn clockwise each step.');
    expect(
      explainRules(
        puzzleWith([
          { attribute: 'count', kind: A, op: 'add', values: [1, 2, 3, 2, 1, 3, 1, 1, 2] },
        ])
      )
    ).toBe('Across each row: the shapes in the first two cells add up to the third.');
    expect(
      explainRules(
        puzzleWith([
          { attribute: 'shade', kind: D, values: [0, 2, 3, 2, 3, 0, 3, 0, 2] },
          { attribute: 'rotation', kind: P, step: -1, values: Array(9).fill(0) },
          { attribute: 'count', kind: A, op: 'sub', values: [3, 1, 2, 4, 1, 3, 2, 1, 1] },
        ])
      )
    ).toBe(
      "Across each row: a quarter turn counterclockwise each step; the third cell has the first cell's shapes minus the second's; and each row has white, mid-tone and dark shapes."
    );
  });

  it('names exactly the three values every row of a distribution holds', () => {
    for (const attribute of RULE_ATTRIBUTES.distribution) {
      for (let seed = 1; seed <= 40; seed++) {
        const rule = sampleRule(D, attribute, createRng(seed));
        const [line] = ruleLines(puzzleWith([rule]));
        const named = DOMAINS[attribute].filter((v) =>
          new RegExp(`\\b${valueWord(attribute, v)}\\b`).test(line)
        );
        for (const row of rows(rule.values)) expect([...row].sort()).toEqual(named);
      }
    }
  });

  it('lists one line per rule', () => {
    expect(ruleLines(puzzleWith([shapes, countUp]))).toEqual([
      'Number: one more shape each step',
      'Shape: each row has a triangle, a dome and a house',
    ]);
    expect(ruleLines(puzzleWith([]))).toEqual([]);
  });

  it('names the features a wrong piece got wrong', () => {
    const answer = { shape: 2, count: 3, size: 1, shade: 3, rotation: 1 };
    const options = [
      answer,
      { ...answer, shade: 2, rotation: 0 },
      { ...answer, shape: 0, count: 2, size: 2 },
      { ...answer, count: 4 },
    ];
    const puzzle = puzzleWith([], answer, options);
    expect(explainMistake(puzzle, 1)).toBe('Your piece had the wrong shade and direction.');
    expect(explainMistake(puzzle, 2)).toBe(
      'Your piece had the wrong shape, number of shapes and size.'
    );
    expect(explainMistake(puzzle, 3)).toBe('Your piece had the wrong number of shapes.');
    expect(explainMistake(puzzle, 0)).toBe('That piece is the right one.');
    expect(explainMistake(puzzle, null)).toBe('Time ran out before you chose a piece.');
  });

  it('joins words the way the explanations need', () => {
    expect(joinWords([])).toBe('');
    expect(joinWords(['a'])).toBe('a');
    expect(joinWords(['a', 'b'])).toBe('a and b');
    expect(joinWords(['a', 'b', 'c'])).toBe('a, b and c');
  });
});
