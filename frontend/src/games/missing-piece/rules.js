// Rule kinds, the rule mix for each level, rule sampling and the player-facing explanations.
import { ATTRIBUTES, DOMAINS, valueWord } from './attributes.js';

export const RULE_KINDS = ['constant', 'progression', 'distribution', 'arithmetic'];

const P = 'progression';
const D = 'distribution';
const A = 'arithmetic';

/** The order rules are added in, for rule_kinds 1, 2 and 3. */
export const RULE_SEQUENCES = {
  1: [P, P, P, P],
  2: [D, P, D, P],
  3: [A, D, P, D],
};

/** Which attributes each kind may act on. */
export const RULE_ATTRIBUTES = {
  constant: ATTRIBUTES,
  progression: ['count', 'size', 'shade', 'rotation'],
  distribution: ATTRIBUTES,
  arithmetic: ['count'],
};

/** Allowed progression steps per attribute. Rotation wraps mod 4. */
export const PROGRESSION_STEPS = {
  count: [1, -1],
  size: [1, -1],
  shade: [1, -1, 2, -2],
  rotation: [1, -1],
};

/** (first, second) count pairs whose result stays in 1-4. */
export const ARITHMETIC_PAIRS = {
  add: [
    [1, 1],
    [1, 2],
    [2, 1],
    [1, 3],
    [3, 1],
    [2, 2],
  ],
  sub: [
    [2, 1],
    [3, 1],
    [3, 2],
    [4, 1],
    [4, 2],
    [4, 3],
  ],
};

export function ruleAllowed(kind, attribute) {
  return (RULE_ATTRIBUTES[kind] ?? []).includes(attribute);
}

export function inDomain(attribute, value) {
  return DOMAINS[attribute].includes(value);
}

/** value + step, wrapping for rotation. May leave the domain for other attributes. */
export function stepValue(attribute, value, step) {
  return attribute === 'rotation' ? (((value + step) % 4) + 4) % 4 : value + step;
}

export function applyArithmetic(op, first, second) {
  return op === 'add' ? first + second : first - second;
}

/** Row start values that keep v, v+s, v+2s inside the domain. */
export function progressionStarts(attribute, step) {
  return DOMAINS[attribute].filter((v) => {
    if (attribute === 'rotation') return true;
    return inDomain(attribute, v + step) && inDomain(attribute, v + 2 * step);
  });
}

/**
 * Every distinct way to put a mix's rules on attributes (unused attributes are constant).
 *
 * @param {string[]} mix Rule kinds, e.g. ['distribution', 'progression'].
 * @param {object} [allowed] Overrides RULE_ATTRIBUTES for some kinds.
 * @returns {Array<Record<string, string>>} attribute -> kind for every attribute, in a fixed order.
 */
export function ruleAssignments(mix, allowed = {}) {
  const attributesFor = (kind) => allowed[kind] ?? RULE_ATTRIBUTES[kind];
  const seen = new Map();
  const place = (index, used) => {
    if (index === mix.length) {
      const assignment = Object.fromEntries(ATTRIBUTES.map((a) => [a, used[a] ?? 'constant']));
      seen.set(ATTRIBUTES.map((a) => assignment[a]).join(','), assignment);
      return;
    }
    for (const attribute of attributesFor(mix[index])) {
      if (!used[attribute]) place(index + 1, { ...used, [attribute]: mix[index] });
    }
  };
  place(0, {});
  return [...seen.values()];
}

/**
 * The rule kinds a level uses: the first ruleCount of the sequence for ruleKinds.
 *
 * @throws {Error} When no such mix exists or it cannot be placed on the attributes.
 */
export function ruleMix(ruleCount, ruleKinds) {
  const sequence = RULE_SEQUENCES[ruleKinds];
  if (!sequence || !Number.isInteger(ruleCount) || ruleCount < 1 || ruleCount > sequence.length) {
    throw new Error(`No rule mix has ${ruleCount} rules of kinds ${ruleKinds}.`);
  }
  const mix = sequence.slice(0, ruleCount);
  if (ruleAssignments(mix).length === 0) {
    throw new Error(`The rule mix ${mix.join(', ')} does not fit the attributes.`);
  }
  return mix;
}

/**
 * Values a player could mistake for a progression's answer: one step short or one step too far.
 * A value counts only if it could itself end row 3 of this progression, so the answer and a
 * near-miss can swap roles. That keeps the options free of clues like "the answer is the most
 * extreme value". A progression that must span the whole domain (size, shade by 2) has none.
 */
export function progressionNearMisses(attribute, step, answer) {
  return [stepValue(attribute, answer, -step), stepValue(attribute, answer, step)].filter(
    (value, i, all) =>
      value !== answer &&
      all.indexOf(value) === i &&
      inDomain(attribute, value) &&
      inDomain(attribute, stepValue(attribute, value, -step)) &&
      inDomain(attribute, stepValue(attribute, value, -2 * step))
  );
}

/** Off-by-one counts for an arithmetic answer. */
export function arithmeticNearMisses(answer) {
  return [answer - 1, answer + 1].filter((value) => inDomain('count', value));
}

/** Progression steps that have near-misses, which are the only ones the generator uses. */
export function usableSteps(attribute) {
  return (PROGRESSION_STEPS[attribute] ?? []).filter((step) =>
    progressionStarts(attribute, step).some(
      (start) =>
        progressionNearMisses(attribute, step, stepValue(attribute, start, 2 * step)).length > 0
    )
  );
}

/**
 * Row-3 starts for a progression whose options take a four-way split (see options.fourWayValues).
 * With uniform starts its answer would often be the value the grid shows least. The chances come
 * from a min-max over shortcut guesses on level 1, where the progression is the only rule:
 * copying or avoiding any cell of rows 1-2, carrying on a line through the gap, the most or least
 * common value. No guess finds the answer more than 0.35 of the time for one attribute, nor more
 * than about 0.33 over level 1, where a count progression (two row starts) always repeats the
 * cell above or the one above that. Every answer stays as likely as with the near-miss weights.
 * - rotation, keyed by the steps from row 1's start to row 2's: the chances that row 3 starts
 *   0, 1, 2 or 3 steps after row 1's start;
 * - shade, keyed by the places of rows 1-2's starts in step order: the chances for each place.
 */
export const FOUR_WAY_ROW_THREE = {
  rotation: { 1: [0.35, 0, 0.25, 0.4], 2: [0.35, 0.15, 0.35, 0.15], 3: [0, 0.25, 0.4, 0.35] },
  shade: { '0,1': [0, 0.625, 0.375], '0,2': [0, 0.625, 0.375], '1,2': [0.75, 0.25, 0] },
};

/** Row 3's start from FOUR_WAY_ROW_THREE, or null when the attribute has no table. */
export function fourWayRowThree(attribute, step, first, second, rng) {
  const table = FOUR_WAY_ROW_THREE[attribute];
  if (!table) return null;
  if (attribute === 'rotation') {
    const offset = (v) => ((((v - first) * step) % 4) + 4) % 4;
    const f = pickWeighted(rng, [0, 1, 2, 3], table[offset(second)]);
    return stepValue(attribute, first, f * step);
  }
  const starts = progressionStarts(attribute, step);
  const order = step > 0 ? starts : [...starts].reverse();
  const weights = table[[order.indexOf(first), order.indexOf(second)].sort().join()];
  return weights && order.length === 3 ? pickWeighted(rng, order, weights) : null;
}

// Picks an item with probability proportional to its weight.
function pickWeighted(rng, items, weights) {
  const total = weights.reduce((sum, w) => sum + w, 0);
  if (total <= 0) return rng.pick(items);
  let r = rng.next() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r < 0) return items[i];
  }
  return items[items.length - 1];
}

/**
 * A random rule of one kind on one attribute. values holds the 3x3 grid row by row.
 *
 * Rows 1-2 are uniform. Row 3 is chosen so that every (answer, near-miss) pair is as likely as
 * the same pair the other way round: a progression's row-3 start is weighted by how many
 * near-misses its answer has, and an arithmetic answer is uniform over what its operation can
 * make. A distribution puts three values on one of DISTRIBUTION_LAYOUTS: every row holds the
 * same three values in a different order.
 *
 * @param {string} kind One of RULE_KINDS.
 * @param {string} attribute One of ATTRIBUTES.
 * @param {{ next: Function, pick: Function, shuffle: Function }} rng From createRng.
 * @param {{ steps?: number[], fourWay?: boolean }} [limits] Progression steps to choose from,
 *   and whether the options will split this attribute four ways (row 3 then follows
 *   FOUR_WAY_ROW_THREE).
 * @returns {{ attribute: string, kind: string, step?: number, op?: string, values: number[] }}
 */
export function sampleRule(kind, attribute, rng, limits = {}) {
  if (!ruleAllowed(kind, attribute)) {
    throw new Error(`A ${kind} rule cannot act on ${attribute}.`);
  }
  if (kind === 'constant') {
    return { attribute, kind, values: Array(9).fill(rng.pick(DOMAINS[attribute])) };
  }
  if (kind === 'progression') {
    const step = rng.pick(limits.steps ?? PROGRESSION_STEPS[attribute]);
    const starts = progressionStarts(attribute, step);
    const weights = starts.map(
      (start) =>
        progressionNearMisses(attribute, step, stepValue(attribute, start, 2 * step)).length
    );
    // Rows 1 and 2 start at different values, so the step is shown in two different places.
    // (Identical rows also read as a distribution and would often be rejected by the solver.)
    const [first, second = first] = rng.shuffle(starts);
    const balanced = limits.fourWay ? fourWayRowThree(attribute, step, first, second, rng) : null;
    const rowStarts = [first, second, balanced ?? pickWeighted(rng, starts, weights)];
    return { attribute, kind, step, values: progressionValues(attribute, step, rowStarts) };
  }
  if (kind === 'distribution') {
    // [answer value, row 3's first value, row 3's second value], each set equally likely.
    const values = rng.shuffle(DOMAINS[attribute]).slice(0, 3);
    const layout = pickWeighted(rng, DISTRIBUTION_LAYOUTS, DISTRIBUTION_WEIGHTS);
    return { attribute, kind, values: distributionGrid(values, layout) };
  }
  const op = rng.pick(['add', 'sub']);
  const pairs = ARITHMETIC_PAIRS[op];
  const answers = [...new Set(pairs.map(([a, b]) => applyArithmetic(op, a, b)))];
  const answer = rng.pick(answers);
  const last = rng.pick(pairs.filter(([a, b]) => applyArithmetic(op, a, b) === answer));
  return {
    attribute,
    kind,
    op,
    values: arithmeticValues(op, [rng.pick(pairs), rng.pick(pairs), last]),
  };
}

/** Grid values for a progression with the given row starts. */
export function progressionValues(attribute, step, starts) {
  return starts.flatMap((start) => {
    const second = stepValue(attribute, start, step);
    return [start, second, stepValue(attribute, second, step)];
  });
}

/** Cells on each line through the gap (cell 8): its row, column, diagonal and anti-diagonal. */
export const GAP_LINES = [
  [6, 7],
  [2, 5],
  [0, 4],
  [1, 3],
];

const ORDERS = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];

/**
 * Distribution layouts, as 9 symbols row by row: 0 is the answer's value, 1 and 2 are the values
 * row 3 starts with, so row 3 is always 1, 2, 0. Rows 1 and 2 are any other orders such that
 * - all three rows differ;
 * - no line through the gap holds one value twice. In a Latin square one of the two diagonals
 *   through the gap always does, and it shows the answer;
 * - columns 1 and 2 do not both hold three different values, which would let the columns read
 *   as a distribution too.
 * The columns are therefore never a Latin square.
 */
export const DISTRIBUTION_LAYOUTS = ORDERS.flatMap((first) =>
  ORDERS.map((second) => [...first, ...second, 1, 2, 0])
).filter((layout) => {
  const rows = [0, 3, 6].map((i) => layout.slice(i, i + 3).join());
  const allDifferent = (column) => new Set([0, 3, 6].map((i) => layout[i + column])).size === 3;
  return (
    new Set(rows).size === 3 &&
    GAP_LINES.every(([a, b]) => layout[a] !== layout[b]) &&
    !(allDifferent(0) && allDifferent(1))
  );
});

const answerCells = (layout) => [layout.indexOf(0), layout.indexOf(0, 3)].join();

/**
 * Weights that make the answer's value equally likely in each of the six cells of rows 1-2
 * (1/3 each, the lowest a value shown once per row can get), so copying any one cell finds it
 * no more often than another.
 */
export const DISTRIBUTION_WEIGHTS = DISTRIBUTION_LAYOUTS.map(
  (layout) =>
    1 / DISTRIBUTION_LAYOUTS.filter((other) => answerCells(other) === answerCells(layout)).length
);

/** Grid values for a distribution layout; values is [answer, row 3 first, row 3 second]. */
export function distributionGrid(values, layout) {
  return layout.map((symbol) => values[symbol]);
}

export function arithmeticValues(op, pairs) {
  return pairs.flatMap(([first, second]) => [first, second, applyArithmetic(op, first, second)]);
}

// Explanations.

const MISTAKE_NAMES = {
  shape: 'shape',
  count: 'number of shapes',
  size: 'size',
  shade: 'shade',
  rotation: 'direction',
};

const LINE_LABELS = {
  shape: 'Shape',
  count: 'Number',
  size: 'Size',
  shade: 'Shade',
  rotation: 'Direction',
};

/** "a", "a and b", "a, b and c". */
export function joinWords(words) {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

const STEP_WORDS = { 1: 'one', 2: 'two' };

function progressionPhrase(attribute, step) {
  const size = Math.abs(step);
  if (attribute === 'count')
    return step > 0 ? 'one more shape each step' : 'one fewer shape each step';
  if (attribute === 'size')
    return step > 0 ? 'the shapes get bigger each step' : 'the shapes get smaller each step';
  if (attribute === 'shade') {
    const shades = size === 1 ? 'one shade' : `${STEP_WORDS[size]} shades`;
    return `${shades} ${step > 0 ? 'darker' : 'lighter'} each step`;
  }
  if (attribute === 'rotation') {
    if (size === 2) return 'a half turn each step';
    return `a quarter turn ${step > 0 ? 'clockwise' : 'counterclockwise'} each step`;
  }
  return `the ${attribute} moves ${STEP_WORDS[size]} along each step`;
}

const article = (word) => (/^[aeiou]/.test(word) ? `an ${word}` : `a ${word}`);

function distributionPhrase(attribute, values) {
  const sorted = [...new Set(values)].sort((a, b) => a - b);
  const words = sorted.map((v) => valueWord(attribute, v));
  if (attribute === 'shape') return `each row has ${joinWords(words.map(article))}`;
  if (attribute === 'count') return `each row has ${joinWords(words)} shapes`;
  if (attribute === 'rotation') return `each row has shapes pointing ${joinWords(words)}`;
  return `each row has ${joinWords(words)} shapes`;
}

function arithmeticPhrase(op) {
  return op === 'add'
    ? 'the shapes in the first two cells add up to the third'
    : "the third cell has the first cell's shapes minus the second's";
}

/** A short phrase for one rule, or null for a constant. */
export function rulePhrase(rule) {
  if (rule.kind === 'progression') return progressionPhrase(rule.attribute, rule.step);
  if (rule.kind === 'distribution') return distributionPhrase(rule.attribute, rule.values);
  if (rule.kind === 'arithmetic') return arithmeticPhrase(rule.op);
  return null;
}

const KIND_ORDER = { progression: 0, arithmetic: 1, distribution: 2 };

function activeRules(puzzle) {
  return puzzle.rules
    .filter((rule) => rule.kind !== 'constant')
    .sort(
      (a, b) =>
        KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
        ATTRIBUTES.indexOf(a.attribute) - ATTRIBUTES.indexOf(b.attribute)
    );
}

/** One line per rule, e.g. ["Number: one more shape each step"]. */
export function ruleLines(puzzle) {
  return activeRules(puzzle).map((rule) => `${LINE_LABELS[rule.attribute]}: ${rulePhrase(rule)}`);
}

/**
 * One short sentence describing every rule, e.g.
 * "Across each row: one more shape each step, and each row has a triangle, a dome and a house."
 */
export function explainRules(puzzle) {
  const phrases = activeRules(puzzle).map(rulePhrase);
  if (phrases.length === 0) return 'Every cell is the same.';
  if (phrases.length === 1) return `Across each row: ${phrases[0]}.`;
  // Phrases may contain commas themselves, so three or more are split with semicolons.
  const separator = phrases.length === 2 ? ', ' : '; ';
  const head = phrases.slice(0, -1).join(separator);
  return `Across each row: ${head}${separator}and ${phrases[phrases.length - 1]}.`;
}

/** What was wrong with the chosen option, e.g. "Your piece had the wrong shade and direction." */
export function explainMistake(puzzle, choiceIndex) {
  if (choiceIndex === null || choiceIndex === undefined) {
    return 'Time ran out before you chose a piece.';
  }
  const chosen = puzzle.options[choiceIndex];
  const answer = puzzle.cells[8];
  const wrong = ATTRIBUTES.filter((attribute) => chosen[attribute] !== answer[attribute]);
  if (wrong.length === 0) return 'That piece is the right one.';
  return `Your piece had the wrong ${joinWords(wrong.map((a) => MISTAKE_NAMES[a]))}.`;
}
