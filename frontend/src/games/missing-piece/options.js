// Answer options as an attribute split tree in the style of I-RAVEN. Each split takes one
// attribute of the answer and offers two or four values for it, and the options are every
// combination, so every offered value of an attribute appears in the same number of options.
// Each offered value is one the answer could have had in another puzzle of the same kind, so the
// options alone say nothing about which one is right.
import { ATTRIBUTES, DOMAINS, sameCell } from './attributes.js';
import { arithmeticNearMisses, progressionNearMisses, stepValue } from './rules.js';

/**
 * The values one attribute of the answer may be swapped for in a two-way split, by rule kind:
 * - constant: any other value (the grid shows only one, so none is closer than another);
 * - progression: one step short or one step too far (see progressionNearMisses);
 * - distribution: half the time another value from the row's set (seen in row 3), otherwise a
 *   value the grid never shows, so neither "most seen" nor "least seen" picks the answer;
 * - arithmetic: one more or one fewer.
 *
 * @returns {number[][]} Groups of values; pick a group, then a value in it.
 */
export function alternativeGroups(rule, answer, cells) {
  const { attribute } = rule;
  const value = answer[attribute];
  const others = DOMAINS[attribute].filter((v) => v !== value);
  if (rule.kind === 'progression') {
    const nearMisses = progressionNearMisses(attribute, rule.step, value);
    // A whole-domain progression has no true near-miss; fall back to one step short.
    return [nearMisses.length ? nearMisses : [stepValue(attribute, value, -rule.step)]];
  }
  if (rule.kind === 'distribution') {
    const set = new Set(rule.values);
    const seen = others.filter((v) => set.has(v));
    const unseen = others.filter((v) => !set.has(v));
    // If the answer copies a visible cell, an option the grid never shows is easy to rule out.
    const answerIsFamiliar = cells.slice(0, 8).some((cell) => sameCell(cell, answer));
    return answerIsFamiliar || unseen.length === 0 ? [seen] : [seen, unseen];
  }
  if (rule.kind === 'arithmetic') return [arithmeticNearMisses(value)];
  return [others];
}

/** One alternative value for an attribute of the answer. */
export function pickAlternative(rule, answer, cells, rng) {
  return rng.pick(rng.pick(alternativeGroups(rule, answer, cells)));
}

/**
 * The four values of a four-way split on a rule's attribute, the answer's among them, or null
 * when the attribute cannot take one.
 * - distribution: the row's three values and one the grid never shows;
 * - progression and arithmetic: four neighbouring values, picked evenly among the runs of four
 *   that hold the answer (all four directions for rotation, all four counts for count). With
 *   the answers sampleRule makes, every value of a run is then equally likely to be the answer.
 */
export function fourWayValues(rule, answer, rng) {
  const domain = DOMAINS[rule.attribute];
  const value = answer[rule.attribute];
  if (rule.kind === 'distribution') {
    const set = [...new Set(rule.values)];
    const unseen = domain.filter((v) => !set.includes(v));
    return unseen.length ? [...set, rng.pick(unseen)] : null;
  }
  if (rule.kind === 'progression' || rule.kind === 'arithmetic') {
    const runs = [];
    for (let i = 0; i + 4 <= domain.length; i++) {
      if (domain.slice(i, i + 4).includes(value)) runs.push(domain.slice(i, i + 4));
    }
    return runs.length ? rng.pick(runs) : null;
  }
  return null;
}

/**
 * The order in which rules take a four-way split, best first: how rarely the answer's value
 * repeats the cell above it or another fixed cell. A rotation progression has four row starts
 * (1/4); a distribution's value sits in each cell of rows 1-2 a third of the time; a shade
 * progression has three starts; a count progression has only two, so its answer always repeats
 * the cell above or the one above that, and splitting it four ways would hand "copy the cell
 * above" a half chance against a quarter.
 */
export function fourWayRank(rule) {
  if (rule.kind === 'progression' && rule.attribute === 'rotation') return 0;
  if (rule.kind === 'distribution') return 1;
  if (rule.kind === 'progression' && rule.attribute === 'shade') return 2;
  if (rule.kind === 'arithmetic') return 3;
  return 4;
}

// Whether fourWayValues has four values for this rule.
function canSplitFourWays({ attribute, kind }) {
  const size = DOMAINS[attribute].length;
  if (kind === 'distribution') return size > 3;
  return (kind === 'progression' || kind === 'arithmetic') && size >= 4;
}

/**
 * The rule attributes the options split four ways: none when there are at least k = log2(n)
 * rules, otherwise the best by fourWayRank (ties in ATTRIBUTES order) until the splits fill k
 * levels. The generator asks before sampling, so a progression can shape its row 3 for it.
 *
 * @param {Record<string, string>} plan attribute -> rule kind.
 * @param {number} n Number of options.
 * @returns {string[]}
 */
export function fourWayAttributes(plan, n) {
  const k = Math.log2(n);
  const rules = ATTRIBUTES.filter((a) => plan[a] !== 'constant').map((a) => ({
    attribute: a,
    kind: plan[a],
  }));
  const chosen = [];
  let levels = Math.min(rules.length, k);
  for (const rule of [...rules].sort((a, b) => fourWayRank(a) - fourWayRank(b))) {
    if (levels >= k) break;
    if (canSplitFourWays(rule)) {
      chosen.push(rule.attribute);
      levels++;
    }
  }
  return chosen;
}

/**
 * Which way a two-way near-miss leans against the answer in how often the grid shows it:
 * 1 when the grid shows it more (a progression's value one step short, which row 3 already has,
 * or another value of a distribution's rows), -1 when less (a step too far, or a value the grid
 * never shows), 0 for arithmetic and constants. Each sign comes up half the time. If every
 * near-miss leans the same way, the answer is the rarest or the commonest option.
 */
export function nearMissLean(rule, answerValue, alternative) {
  if (rule.kind === 'progression') {
    return alternative === stepValue(rule.attribute, answerValue, -rule.step) ? 1 : -1;
  }
  if (rule.kind === 'distribution') return rule.values.includes(alternative) ? 1 : -1;
  return 0;
}

/**
 * The options for a puzzle: a tree of k = log2(n) binary splits.
 * - Rule attributes are split first, in random order. When there are more rules than k, a
 *   distribution is left out first: its answer's value shows twice in rows 1-2 while an unseen
 *   near-miss shows nowhere, so it is the rule most exposed to copying a cell.
 * - When there are fewer rules than k, the rules fourWayAttributes picks are split four ways
 *   (two levels). Varying a constant attribute hands every "look like the neighbours" guess a
 *   free elimination, so a constant is varied only when the rules cannot fill the tree.
 *
 * @param {object} answer The answer cell.
 * @param {{ rules: object[], cells: object[] }} puzzle Rules in ATTRIBUTES order and the grid.
 * @param {number} n Number of options, a power of two (4 or 8 in the game).
 * @param {object} rng From createRng.
 * @returns {{ options: object[], answerIndex: number, varied: string[],
 *   splits: Array<{ attribute: string, values: number[] }> }}
 */
export function buildOptions(answer, puzzle, n, rng) {
  const k = Math.log2(n);
  if (!Number.isInteger(k) || k < 1 || k > ATTRIBUTES.length) {
    throw new Error(`Option count ${n} is not a power of two between 2 and 32.`);
  }
  const of = (test) => rng.shuffle(puzzle.rules.filter(test));
  const fourWay = fourWayAttributes(
    Object.fromEntries(puzzle.rules.map((rule) => [rule.attribute, rule.kind])),
    n
  );
  const splits = [
    ...of((rule) => rule.kind !== 'constant' && rule.kind !== 'distribution'),
    ...of((rule) => rule.kind === 'distribution'),
  ]
    .slice(0, k)
    .map((rule) => ({
      rule,
      values: fourWay.includes(rule.attribute) ? fourWayValues(rule, answer, rng) : null,
    }));
  const levels = splits.length + fourWay.length;
  if (levels < k) {
    for (const rule of of((r) => r.kind === 'constant').slice(0, k - levels)) {
      splits.push({ rule, values: null });
    }
  }

  let options = [answer];
  const offered = splits.map(({ rule, values }) => {
    const { attribute } = rule;
    const choices = values ?? [answer[attribute], pickAlternative(rule, answer, puzzle.cells, rng)];
    options = options.flatMap((option) => choices.map((v) => ({ ...option, [attribute]: v })));
    return { attribute, values: choices };
  });
  options = rng.shuffle(options);
  const varied = ATTRIBUTES.filter((a) => offered.some((split) => split.attribute === a));
  return {
    options,
    answerIndex: options.findIndex((o) => sameCell(o, answer)),
    varied,
    splits: offered,
  };
}
