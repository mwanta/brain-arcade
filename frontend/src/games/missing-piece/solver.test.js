import { describe, expect, it } from '@jest/globals';
import { ATTRIBUTES, DOMAINS } from './attributes.js';
import {
  consistentOptions,
  predictLine,
  readAttribute,
  readsOneWay,
  solvePuzzle,
} from './solver.js';

const BASE = { shape: 0, count: 1, size: 1, shade: 1, rotation: 0 };

// Eight visible cells from one row-major list of values per attribute.
function grid(valuesByAttribute) {
  return Array.from({ length: 8 }, (_, i) =>
    Object.fromEntries(
      ATTRIBUTES.map((a) => [a, valuesByAttribute[a] ? valuesByAttribute[a][i] : BASE[a]])
    )
  );
}

const predicted = (attribute, lines) => [
  ...new Set(predictLine(attribute, lines).map((p) => p.value)),
];

describe('predictLine', () => {
  it('reads constants, progressions, distributions and arithmetic', () => {
    expect(
      predicted('shape', [
        [2, 2, 2],
        [2, 2, 2],
        [2, 2],
      ])
    ).toEqual([2]);
    expect(
      predicted('shade', [
        [0, 0, 0],
        [3, 3, 3],
        [1, 1],
      ])
    ).toEqual([1]);
    expect(
      predicted('shade', [
        [0, 1, 2],
        [2, 3, 4],
        [1, 2],
      ])
    ).toEqual([3]);
    expect(
      predicted('shade', [
        [4, 2, 0],
        [4, 2, 0],
        [4, 2],
      ])
    ).toEqual([0]);
    expect(
      predicted('rotation', [
        [2, 3, 0],
        [3, 0, 1],
        [1, 2],
      ])
    ).toEqual([3]);
    expect(
      predicted('rotation', [
        [1, 0, 3],
        [0, 3, 2],
        [3, 2],
      ])
    ).toEqual([1]);
    expect(
      predicted('shape', [
        [0, 2, 4],
        [2, 4, 0],
        [4, 0],
      ])
    ).toEqual([2]);
    expect(
      predicted('count', [
        [1, 2, 3],
        [2, 1, 3],
        [1, 1],
      ])
    ).toEqual([2]);
    expect(
      predicted('count', [
        [4, 1, 3],
        [3, 2, 1],
        [4, 2],
      ])
    ).toEqual([2]);
  });

  it('accepts any order of one three-value set, not only Latin squares', () => {
    expect(
      predicted('shade', [
        [0, 2, 4],
        [0, 2, 4],
        [2, 0],
      ])
    ).toEqual([4]);
  });

  it('drops predictions outside the domain', () => {
    expect(
      predictLine('count', [
        [2, 3, 4],
        [2, 3, 4],
        [3, 4],
      ])
    ).toEqual([{ hypothesis: 'distribution', value: 2 }]);
    expect(
      predictLine('count', [
        [2, 3, 4],
        [1, 2, 3],
        [3, 4],
      ])
    ).toEqual([]);
  });

  it('names every hypothesis that fits', () => {
    const names = predictLine('count', [
      [1, 2, 3],
      [1, 2, 3],
      [1, 2],
    ]).map((p) => p.hypothesis);
    expect(names.sort()).toEqual(['arithmetic-add', 'distribution', 'progression+1']);
  });
});

describe('solvePuzzle', () => {
  it('solves a grid with one answer', () => {
    const cells = grid({ count: [1, 2, 3, 2, 3, 4, 1, 2], shape: [0, 2, 4, 2, 4, 0, 4, 0] });
    expect(solvePuzzle(cells)).toEqual({ unique: true, answer: { ...BASE, count: 3, shape: 2 } });
  });

  it('rejects a grid that reads two ways', () => {
    // 1 2 3 / 1 2 3 / 2 3 ? is "one more each step" (4) or "each row has 1, 2 and 3" (1).
    const cells = grid({ count: [1, 2, 3, 1, 2, 3, 2, 3] });
    expect(solvePuzzle(cells)).toEqual({ unique: false, answer: null });
    // Adding (1+2=3, 2+1=3) or the set {1, 2, 3}: 3 then 1 gives 4 or 2.
    expect(solvePuzzle(grid({ count: [1, 2, 3, 2, 1, 3, 3, 1] })).unique).toBe(false);
  });

  it('rejects a grid that no rule explains', () => {
    expect(solvePuzzle(grid({ shade: [0, 3, 1, 4, 4, 2, 0, 1] }))).toEqual({
      unique: false,
      answer: null,
    });
  });

  it('reads the columns too', () => {
    const cells = grid({ shade: [0, 1, 2, 1, 2, 3, 2, 3] });
    const { rows, columns } = readAttribute(cells, 'shade');
    expect(rows.map((p) => p.value)).toEqual([4]);
    expect(columns.map((p) => p.value)).toEqual([4]);
    expect(solvePuzzle(cells).unique).toBe(true);
  });

  it('never meets a column reading that contradicts a unique row reading (exhaustive)', () => {
    // Every grid of one attribute, for the attributes with up to four values. All the hypotheses
    // compute the third value from the first two, so a column reading can only agree.
    for (const attribute of ['count', 'size', 'rotation']) {
      const domain = DOMAINS[attribute];
      const total = domain.length ** 8;
      let uniqueRows = 0;
      const conflicts = [];
      for (let n = 0; n < total; n++) {
        const values = [];
        let x = n;
        for (let i = 0; i < 8; i++) {
          values.push(domain[x % domain.length]);
          x = Math.floor(x / domain.length);
        }
        const cells = values.map((v) => ({ [attribute]: v }));
        const { rows, columns } = readAttribute(cells, attribute);
        const answers = new Set(rows.map((p) => p.value));
        if (answers.size !== 1) continue;
        uniqueRows++;
        const [answer] = answers;
        if (columns.some((p) => p.value !== answer)) conflicts.push(values);
      }
      expect(uniqueRows).toBeGreaterThan(0);
      expect(conflicts).toEqual([]);
    }
  });
});

describe('consistentOptions', () => {
  it('returns the options equal to the solved answer', () => {
    const cells = grid({ count: [1, 2, 3, 2, 3, 4, 1, 2] });
    const answer = { ...BASE, count: 3 };
    const puzzle = {
      cells: [...cells, answer],
      options: [{ ...answer, count: 4 }, answer, { ...answer, shade: 3 }, { ...answer, count: 2 }],
    };
    expect(consistentOptions(puzzle)).toEqual([1]);
    expect(consistentOptions({ ...puzzle, options: [puzzle.options[0]] })).toEqual([]);
  });

  it('returns nothing when the grid has no single answer', () => {
    const cells = grid({ count: [1, 2, 3, 1, 2, 3, 2, 3] });
    expect(consistentOptions({ cells: [...cells, BASE], options: [BASE] })).toEqual([]);
  });
});

describe('extended reading', () => {
  it('adds repeated lines and sums of sizes and shades', () => {
    const lines = [
      [1, 2, 3],
      [2, 1, 3],
      [3, 1],
    ];
    expect(predicted('shade', lines)).toEqual([2]);
    expect(predictLine('shade', lines, { extended: true })).toEqual([
      { hypothesis: 'distribution', value: 2 },
      { hypothesis: 'arithmetic-add', value: 4 },
    ]);
    expect(
      predictLine(
        'count',
        [
          [1, 2, 4],
          [3, 1, 2],
          [1, 2],
        ],
        { extended: true }
      )
    ).toEqual([{ hypothesis: 'repeat-line-1', value: 4 }]);
    // Rotation has no sums even then.
    expect(
      predictLine(
        'rotation',
        [
          [0, 1, 1],
          [1, 2, 3],
          [2, 1],
        ],
        { extended: true }
      )
    ).toEqual([]);
  });

  it('finds a second answer the plain reading misses', () => {
    // Counts 2 1 1 / 4 2 2 / 3 2 ?: subtracting gives 1, the third column repeating the second
    // gives 2.
    const cells = grid({ count: [2, 1, 1, 4, 2, 2, 3, 2] });
    expect(solvePuzzle(cells)).toEqual({ unique: true, answer: { ...BASE, count: 1 } });
    const { columns } = readAttribute(cells, 'count', { extended: true });
    expect(columns).toContainEqual({ hypothesis: 'repeat-line-2', value: 2 });
    expect(readsOneWay(cells)).toBe(false);
    expect(readsOneWay(grid({ count: [1, 2, 3, 2, 3, 4, 1, 2] }))).toBe(true);
  });
});
