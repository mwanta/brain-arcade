// Puzzle generation: sample rules, build the grid, check it with the solver, then build options.
import { createRng } from '../drift/random.js';
import { ATTRIBUTES, DOMAINS, cellKey, sameCell } from './attributes.js';
import { buildOptions, fourWayAttributes, nearMissLean } from './options.js';
import {
  RULE_ATTRIBUTES,
  explainRules,
  ruleAssignments,
  sampleRule,
  usableSteps,
} from './rules.js';
import { consistentOptions, readAttribute, readsOneWay, solvePuzzle } from './solver.js';

/** Tries per puzzle before generation gives up. */
export const MAX_TRIES = 200;

/**
 * Progressions the generator uses. Size (3 values) and shade by 2 must span the whole domain, so
 * every row is identical and the answer is always an end value; they are left out.
 */
export const GENERATED_PROGRESSIONS = Object.fromEntries(
  RULE_ATTRIBUTES.progression
    .map((attribute) => [attribute, usableSteps(attribute)])
    .filter(([, steps]) => steps.length > 0)
);

/**
 * Attributes the generator puts a distribution on: those with a value outside any 3-value set.
 * On size every value is in the set, so the wrong options all appear three times and the answer
 * twice, and counting alone finds it.
 */
export const GENERATED_DISTRIBUTIONS = RULE_ATTRIBUTES.distribution.filter(
  (attribute) => DOMAINS[attribute].length > 3
);

function mix32(h) {
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
}

/** A uint31 seed for one puzzle of a run. */
export function puzzleSeed(runSeed, levelNumber, index) {
  let h = mix32((runSeed >>> 0) ^ 0x9e3779b9);
  h = mix32(h ^ Math.imul(levelNumber + 1, 0x85ebca6b));
  h = mix32(h ^ Math.imul(index + 1, 0xc2b2ae35));
  return h >>> 1;
}

/** Every rule -> attribute assignment a level can use, in a fixed order. */
export function levelAssignments(levelRules) {
  return ruleAssignments(levelRules.mix, {
    progression: Object.keys(GENERATED_PROGRESSIONS),
    distribution: GENERATED_DISTRIBUTIONS,
  });
}

export function gridFromRules(rules) {
  return Array.from({ length: 9 }, (_, i) =>
    Object.fromEntries(ATTRIBUTES.map((attribute, j) => [attribute, rules[j].values[i]]))
  );
}

/**
 * The checks every generated grid passes:
 * - the solver finds exactly the generated answer;
 * - the extended reading (a repeated line, sizes or shades that add up) finds no other answer,
 *   so no player can defend a second piece;
 * - an arithmetic rule is the only way to read its rows, so arithmetic levels need arithmetic;
 * - with two or more rules, the answer is not a copy of a visible cell, so "pick the option I
 *   have already seen" does not work. (With one rule the answer always repeats a cell.)
 */
export function gridIsSound(cells, rules) {
  const visible = cells.slice(0, 8);
  const { unique, answer } = solvePuzzle(visible);
  if (!unique || !sameCell(answer, cells[8]) || !readsOneWay(visible)) return false;
  const arithmeticIsClear = rules.every(
    (rule) =>
      rule.kind !== 'arithmetic' ||
      readAttribute(visible, rule.attribute).rows.every((p) => p.hypothesis.startsWith('arith'))
  );
  const ruleCount = rules.filter((rule) => rule.kind !== 'constant').length;
  const answerIsNew = ruleCount < 2 || !visible.some((cell) => sameCell(cell, answer));
  return arithmeticIsClear && answerIsNew;
}

// How often each option's features appear in the visible grid, summed over the features.
function featureCounts(puzzle) {
  const visible = puzzle.cells.slice(0, 8);
  return puzzle.options.map((option) =>
    ATTRIBUTES.reduce(
      (sum, attribute) => sum + visible.filter((c) => c[attribute] === option[attribute]).length,
      0
    )
  );
}

const isOnly = (totals, index, target) =>
  totals.filter((t) => t === target).length === 1 && totals[index] === target;

/**
 * Whether the answer is the one option whose features are, in total, the rarest in the grid.
 * A progression's answer continues past row 3 while its step-short near-miss repeats a row-3
 * value, so answers lean rare. See frequencyGivesAway.
 */
export function answerIsRarest(puzzle) {
  const totals = featureCounts(puzzle);
  return isOnly(totals, puzzle.answerIndex, Math.min(...totals));
}

/** Whether the answer is the one option whose features are, in total, the commonest. */
export function answerIsCommonest(puzzle) {
  const totals = featureCounts(puzzle);
  return isOnly(totals, puzzle.answerIndex, Math.max(...totals));
}

/** The nearMissLean of each two-way split on a rule, leaving out zeros. */
export function splitLeans(puzzle, splits) {
  const answer = puzzle.cells[8];
  return splits.flatMap(({ attribute, values }) => {
    if (values.length !== 2) return [];
    const rule = puzzle.rules.find((r) => r.attribute === attribute);
    const alternative = values.find((v) => v !== answer[attribute]);
    const lean = nearMissLean(rule, answer[attribute], alternative);
    return lean ? [lean] : [];
  });
}

/**
 * Whether a lone rule takes the whole four-option split. Its row 3 then follows
 * FOUR_WAY_ROW_THREE, which already balances guessing by how often features appear against
 * copying a cell, so frequencyGivesAway does not apply.
 */
export function isLoneRule(plan, optionCount) {
  return ATTRIBUTES.filter((a) => plan[a] !== 'constant').length === 1 && optionCount === 4;
}

/**
 * Whether counting how often the options' features appear in the grid gives the answer away.
 * - With two or more leaning near-misses (see nearMissLean): whether they all lean the same way.
 *   Each lean comes up half the time on its own and swapping an answer with its near-miss
 *   either keeps it or flips it, so rejecting these keeps every (answer, near-miss) pair as
 *   likely as the same pair reversed.
 * - Otherwise: whether the answer is the single rarest or the single commonest option.
 *   Rejecting only the rarest would drop near-misses one step short more often than one step
 *   too far, so a pair like {1, 2} would favour one value.
 */
export function frequencyGivesAway(puzzle, splits) {
  const leans = splitLeans(puzzle, splits);
  if (leans.length >= 2) return leans.every((lean) => lean === leans[0]);
  return answerIsRarest(puzzle) || answerIsCommonest(puzzle);
}

function sampleRules(plan, rng, fourWay) {
  return ATTRIBUTES.map((attribute) =>
    sampleRule(plan[attribute], attribute, rng, {
      steps: GENERATED_PROGRESSIONS[attribute],
      fourWay: fourWay.includes(attribute),
    })
  );
}

/**
 * Generate one verified puzzle and report how many tries it took.
 *
 * @param {object} levelRules From readLevelRules.
 * @param {number} seed Puzzle seed.
 * @param {Record<string, string>} [assignment] attribute -> rule kind; random when omitted.
 * @returns {{ puzzle: object, attempts: number }}
 */
export function generatePuzzleWithStats(levelRules, seed, assignment = null) {
  const rng = createRng(seed);
  const plan = assignment ?? rng.pick(levelAssignments(levelRules));
  const lone = isLoneRule(plan, levelRules.optionCount);
  const fourWay = fourWayAttributes(plan, levelRules.optionCount);
  for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
    const rules = sampleRules(plan, rng, fourWay);
    const cells = gridFromRules(rules);
    if (!gridIsSound(cells, rules)) continue;
    const { options, answerIndex, splits } = buildOptions(
      cells[8],
      { rules, cells },
      levelRules.optionCount,
      rng
    );
    const puzzle = {
      id: `mp-${levelRules.levelNumber}-${seed}`,
      seed,
      levelNumber: levelRules.levelNumber,
      rules,
      cells,
      options,
      answerIndex,
      explanation: '',
    };
    puzzle.explanation = explainRules(puzzle);
    const consistent = consistentOptions(puzzle);
    if (consistent.length !== 1 || consistent[0] !== answerIndex) continue;
    if (!lone && frequencyGivesAway(puzzle, splits)) continue;
    return { puzzle, attempts: attempt };
  }
  throw new Error(
    `Could not generate a Missing Piece puzzle for level ${levelRules.levelNumber} (seed ${seed}).`
  );
}

/** One verified puzzle. Throws after MAX_TRIES failed tries. */
export function generatePuzzle(levelRules, seed, assignment = null) {
  return generatePuzzleWithStats(levelRules, seed, assignment).puzzle;
}

const gridKey = (puzzle) => puzzle.cells.map(cellKey).join('|');

// Assignments in a seeded order, so consecutive puzzles put the rules on different attributes.
function assignmentOrder(levelRules, seed) {
  return createRng(puzzleSeed(seed, levelRules.levelNumber, 0x7ffff)).shuffle(
    levelAssignments(levelRules)
  );
}

/** The puzzles for one level of a run, all different. Deterministic for a run seed. */
export function generateLevelPuzzles(levelRules, runSeed) {
  const order = assignmentOrder(levelRules, runSeed);
  const puzzles = [];
  const seen = new Set();
  for (let index = 0; index < levelRules.trialCount; index++) {
    let puzzle;
    for (let salt = 0; !puzzle || seen.has(gridKey(puzzle)); salt++) {
      const seed = puzzleSeed(runSeed, levelRules.levelNumber, index + salt * 1000);
      puzzle = generatePuzzle(levelRules, seed, order[index % order.length]);
    }
    seen.add(gridKey(puzzle));
    puzzles.push(puzzle);
  }
  return puzzles;
}

/** Practice puzzle number index for a level; endless and deterministic for a practice seed. */
export function generatePracticePuzzle(levelRules, practiceSeed, index) {
  const order = assignmentOrder(levelRules, practiceSeed);
  const seed = puzzleSeed(practiceSeed, levelRules.levelNumber, index);
  return generatePuzzle(levelRules, seed, order[index % order.length]);
}
