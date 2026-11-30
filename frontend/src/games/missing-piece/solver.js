// An independent solver. Its hypotheses are wider than what the generator makes, so a puzzle it
// calls unique has one defensible answer even for a player who reads the grid differently.
import { ATTRIBUTES, sameCell } from './attributes.js';
import { applyArithmetic, inDomain, stepValue } from './rules.js';

/** Progression steps the solver tries on every ordered attribute (rotation wraps). */
export const SOLVER_STEPS = [1, -1, 2, -2];

const fitsProgression = (attribute, line, step) =>
  line[1] === stepValue(attribute, line[0], step) &&
  line[2] === stepValue(attribute, line[1], step);

/** Attributes the extended reading also adds and subtracts (count always does). */
export const EXTENDED_ARITHMETIC = ['count', 'size', 'shade'];

/**
 * Every hypothesis that fits two complete lines and the first two values of a third, with the
 * value it predicts for the missing one. Predictions outside the domain are dropped.
 *
 * The extended reading adds looser ideas a player may still defend: the third line repeats the
 * first or the second, and sizes or shades add up like counts.
 *
 * @param {string} attribute One of ATTRIBUTES.
 * @param {[number[], number[], number[]]} lines Two lines of three values, then a line of two.
 * @param {{ extended?: boolean }} [reading]
 * @returns {Array<{ hypothesis: string, value: number }>}
 */
export function predictLine(attribute, [first, second, partial], { extended = false } = {}) {
  const predictions = [];
  const predict = (hypothesis, value) => {
    if (inDomain(attribute, value)) predictions.push({ hypothesis, value });
  };
  const full = [first, second];

  const flat = [...first, ...second, ...partial];
  if (flat.every((v) => v === flat[0])) predict('constant-grid', flat[0]);
  if (full.every((l) => l[0] === l[1] && l[1] === l[2]) && partial[0] === partial[1]) {
    predict('constant-line', partial[0]);
  }

  // Shape has no order for the player, but trying it anyway only makes the check stricter.
  for (const step of SOLVER_STEPS) {
    if (
      full.every((l) => fitsProgression(attribute, l, step)) &&
      partial[1] === stepValue(attribute, partial[0], step)
    ) {
      predict(`progression${step > 0 ? '+' : ''}${step}`, stepValue(attribute, partial[1], step));
    }
  }

  const set = new Set(first);
  if (
    set.size === 3 &&
    second.every((v) => set.has(v)) &&
    new Set(second).size === 3 &&
    partial[0] !== partial[1] &&
    partial.every((v) => set.has(v))
  ) {
    predict(
      'distribution',
      [...set].find((v) => !partial.includes(v))
    );
  }

  if (attribute === 'count' || (extended && EXTENDED_ARITHMETIC.includes(attribute))) {
    for (const op of ['add', 'sub']) {
      if (full.every((l) => l[2] === applyArithmetic(op, l[0], l[1]))) {
        predict(`arithmetic-${op}`, applyArithmetic(op, partial[0], partial[1]));
      }
    }
  }

  if (extended) {
    full.forEach((line, i) => {
      if (line[0] === partial[0] && line[1] === partial[1])
        predict(`repeat-line-${i + 1}`, line[2]);
    });
  }
  return predictions;
}

/** The eight visible values of one attribute, read as rows and as columns. */
export function readAttribute(cells8, attribute, reading = {}) {
  const v = cells8.map((cell) => cell[attribute]);
  return {
    rows: predictLine(attribute, [v.slice(0, 3), v.slice(3, 6), v.slice(6, 8)], reading),
    columns: predictLine(
      attribute,
      [
        [v[0], v[3], v[6]],
        [v[1], v[4], v[7]],
        [v[2], v[5]],
      ],
      reading
    ),
  };
}

/**
 * Whether the grid has one answer even under the extended reading, along rows and columns. For
 * example, with counts 2 1 1 / 4 2 2 / 3 2 ?, "the third column repeats the second" says 2
 * where subtraction says 1.
 */
export function readsOneWay(cells8) {
  return ATTRIBUTES.every((attribute) => {
    const { rows, columns } = readAttribute(cells8, attribute, { extended: true });
    return new Set([...rows, ...columns].map((p) => p.value)).size === 1;
  });
}

/**
 * Solve a grid from its first eight cells.
 *
 * unique is true when every attribute has exactly one predicted value along the rows and no
 * hypothesis along the columns predicts anything else. answer is the row answer whenever each
 * attribute has exactly one row prediction (even if a column reading disagrees), otherwise null.
 *
 * @param {Array<object>} cells8 Cells 0-7, row-major.
 * @returns {{ unique: boolean, answer: object | null }}
 */
export function solvePuzzle(cells8) {
  let unique = true;
  const answer = {};
  for (const attribute of ATTRIBUTES) {
    const { rows, columns } = readAttribute(cells8, attribute);
    const values = new Set(rows.map((p) => p.value));
    if (values.size !== 1) return { unique: false, answer: null };
    const [value] = values;
    answer[attribute] = value;
    if (columns.some((p) => p.value !== value)) unique = false;
  }
  return { unique, answer };
}

/** Indices of the options equal to the solved answer. */
export function consistentOptions(puzzle) {
  const { answer } = solvePuzzle(puzzle.cells.slice(0, 8));
  if (!answer) return [];
  return puzzle.options.flatMap((option, index) => (sameCell(option, answer) ? [index] : []));
}
