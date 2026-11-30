// The how-to-play steps. Each puzzle is written by hand in the same shape the generator makes,
// and a test checks that the solver finds exactly its answer.
import { ATTRIBUTES } from './attributes.js';
import {
  DISTRIBUTION_LAYOUTS,
  distributionGrid,
  explainRules,
  progressionValues,
  ruleLines,
} from './rules.js';

const constant = (attribute, value) => ({
  attribute,
  kind: 'constant',
  values: Array(9).fill(value),
});

const progression = (attribute, step, rowStarts) => ({
  attribute,
  kind: 'progression',
  step,
  values: progressionValues(attribute, step, rowStarts),
});

// values is [answer, row 3 first, row 3 second]; layout is one of DISTRIBUTION_LAYOUTS.
const distribution = (attribute, values, layout) => {
  if (!DISTRIBUTION_LAYOUTS.some((known) => known.join() === layout.join())) {
    throw new Error(`Not a distribution layout: ${layout.join('')}`);
  }
  return { attribute, kind: 'distribution', values: distributionGrid(values, layout) };
};

/**
 * A Puzzle from its rules and options. Each option is written as the changes from the answer,
 * in the order it is shown.
 */
function handMade(id, rules, optionChanges) {
  const byAttribute = Object.fromEntries(rules.map((rule) => [rule.attribute, rule]));
  const ordered = ATTRIBUTES.map((attribute) => byAttribute[attribute]);
  const cells = Array.from({ length: 9 }, (_, i) =>
    Object.fromEntries(ordered.map((rule) => [rule.attribute, rule.values[i]]))
  );
  const options = optionChanges.map((changes) => ({ ...cells[8], ...changes }));
  const puzzle = {
    id,
    seed: 0,
    levelNumber: 0,
    rules: ordered,
    cells,
    options,
    answerIndex: optionChanges.findIndex((changes) => Object.keys(changes).length === 0),
    explanation: '',
  };
  puzzle.explanation = explainRules(puzzle);
  return puzzle;
}

// Shapes: 0 triangle, 1 teardrop, 2 dome, 3 arrowhead, 4 house.

// One, two, three / two, three, four / one, two, ? -> three light triangles.
const countPuzzle = handMade(
  'tutorial-count',
  [
    constant('shape', 0),
    progression('count', 1, [1, 2, 1]),
    constant('size', 1),
    constant('shade', 1),
    constant('rotation', 0),
  ],
  [{ count: 4 }, { shade: 3 }, {}, { count: 4, shade: 3 }]
);

// Triangle, dome, house in every row -> the last row is missing the dome.
// Rows: triangle dome house / house dome triangle / house triangle ?
const shapesPuzzle = handMade(
  'tutorial-shapes',
  [
    distribution('shape', [2, 4, 0], [2, 0, 1, 1, 0, 2, 1, 2, 0]),
    constant('count', 2),
    constant('size', 1),
    constant('shade', 2),
    constant('rotation', 0),
  ],
  [{ shape: 4 }, {}, { rotation: 3 }, { shape: 4, rotation: 3 }]
);

// Shade one step darker along each row, and teardrop, arrowhead, house in every row.
// Shapes: teardrop house arrowhead / arrowhead house teardrop / house teardrop ?
const twoRulesPuzzle = handMade(
  'tutorial-two-rules',
  [
    distribution('shape', [3, 4, 1], [2, 1, 0, 0, 1, 2, 1, 2, 0]),
    constant('count', 1),
    constant('size', 2),
    progression('shade', 1, [0, 2, 1]),
    constant('rotation', 0),
  ],
  [
    { shade: 2, count: 2 },
    { shape: 4 },
    { shade: 2 },
    { shape: 4, count: 2 },
    { shape: 4, shade: 2, count: 2 },
    {},
    { count: 2 },
    { shape: 4, shade: 2 },
  ]
);

/**
 * The tutorial, in order. Steps with a puzzle are played like the game (untimed); the last step
 * explains the scored game and has no puzzle.
 *
 * @type {Array<{ id: string, title: string, body: string, puzzle: object | null, hint: string,
 *   ruleLines: string[] }>}
 */
export const TUTORIAL_STEPS = [
  {
    id: 'count',
    title: 'Find the pattern',
    body: 'Every row follows the same rule. Here, each step along a row adds one more shape. Pick the piece that finishes the last row.',
    puzzle: countPuzzle,
    hint: 'Count along each row: 1, 2, 3 and then 2, 3, 4. The last row starts 1, 2 ...',
    ruleLines: ruleLines(countPuzzle),
  },
  {
    id: 'shapes',
    title: 'Same three shapes',
    body: 'Now every row has a triangle, a dome and a house, each in a different order. The last row is missing one of them.',
    puzzle: shapesPuzzle,
    hint: 'The last row has a house and a triangle. Which shape is not there yet?',
    ruleLines: ruleLines(shapesPuzzle),
  },
  {
    id: 'two-rules',
    title: 'Two rules at once',
    body: 'Harder grids use more than one rule. Here the shade gets one step darker along each row, and every row has the same three shapes. Check every feature: shape, number, size, shade and direction. You can also press 1 to 8 to choose.',
    puzzle: twoRulesPuzzle,
    hint: 'Work out the shade first, then the shape, then check the number of shapes.',
    ruleLines: ruleLines(twoRulesPuzzle),
  },
  {
    id: 'game',
    title: 'In the game',
    body: 'Each puzzle has a time bar, and the time limit is part of the test. You can make 1 mistake per level. As you go up, new rules join in, and each new rule is explained before its level starts. Practice mode has no clock and saves nothing.',
    puzzle: null,
    hint: 'Try a few practice puzzles first if you want to warm up.',
    ruleLines: [],
  },
];
