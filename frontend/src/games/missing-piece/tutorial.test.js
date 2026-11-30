import { describe, expect, it } from '@jest/globals';
import { ATTRIBUTES, DOMAINS, cellKey, describeCell, sameCell } from './attributes.js';
import { DISTRIBUTION_LAYOUTS, explainRules, ruleLines } from './rules.js';
import { consistentOptions, readsOneWay, solvePuzzle } from './solver.js';
import { TUTORIAL_STEPS } from './tutorial.js';

const puzzles = TUTORIAL_STEPS.filter((step) => step.puzzle).map((step) => step.puzzle);

// Independent of the solver: does a full 3x3 list of values fit one rule family along the rows?
function rowsFit(attribute, v) {
  const rows = [v.slice(0, 3), v.slice(3, 6), v.slice(6, 9)];
  const step = (x, s) => (attribute === 'rotation' ? (x + s + 4) % 4 : x + s);
  const set = [...new Set(rows[0])].sort().join();
  return (
    rows.every(([a, b, c]) => a === b && b === c) ||
    [1, -1, 2, -2].some((s) => rows.every(([a, b, c]) => b === step(a, s) && c === step(b, s))) ||
    rows.every((r) => new Set(r).size === 3 && [...r].sort().join() === set) ||
    (attribute === 'count' &&
      (rows.every(([a, b, c]) => c === a + b) || rows.every(([a, b, c]) => c === a - b)))
  );
}

describe('TUTORIAL_STEPS', () => {
  it('has the four steps in order, the last without a puzzle', () => {
    expect(TUTORIAL_STEPS.map((s) => s.id)).toEqual(['count', 'shapes', 'two-rules', 'game']);
    for (const step of TUTORIAL_STEPS) {
      expect(step.title.length).toBeGreaterThan(0);
      expect(step.body.length).toBeGreaterThan(40);
      expect(step.body.length).toBeLessThan(400);
      expect(step.hint.length).toBeGreaterThan(0);
      expect(Array.isArray(step.ruleLines)).toBe(true);
    }
    expect(TUTORIAL_STEPS[3].puzzle).toBeNull();
    expect(TUTORIAL_STEPS[3].ruleLines).toEqual([]);
    expect(puzzles.map((p) => p.options.length)).toEqual([4, 4, 8]);
  });

  it('solves each puzzle uniquely to its authored answer', () => {
    for (const puzzle of puzzles) {
      expect(solvePuzzle(puzzle.cells.slice(0, 8))).toEqual({
        unique: true,
        answer: puzzle.cells[8],
      });
      expect(sameCell(puzzle.options[puzzle.answerIndex], puzzle.cells[8])).toBe(true);
      expect(consistentOptions(puzzle)).toEqual([puzzle.answerIndex]);
      // Of all 1200 possible cells, only the answer makes every row fit a rule.
      const fits = ATTRIBUTES.map((a) =>
        DOMAINS[a].filter((v) => rowsFit(a, [...puzzle.cells.slice(0, 8).map((c) => c[a]), v]))
      );
      expect(fits.reduce((n, values) => n * values.length, 1)).toBe(1);
      expect(Object.fromEntries(ATTRIBUTES.map((a, i) => [a, fits[i][0]]))).toEqual(
        puzzle.cells[8]
      );
      expect(readsOneWay(puzzle.cells.slice(0, 8))).toBe(true);
    }
  });

  it('lays distributions out as the game does, with no value twice on a line through the gap', () => {
    const layouts = DISTRIBUTION_LAYOUTS.map((layout) => layout.join(''));
    for (const puzzle of puzzles) {
      for (const rule of puzzle.rules.filter((r) => r.kind === 'distribution')) {
        const symbols = [rule.values[8], rule.values[6], rule.values[7]];
        expect(layouts).toContain(rule.values.map((v) => symbols.indexOf(v)).join(''));
        for (const [a, b] of [
          [2, 5],
          [0, 4],
          [1, 3],
        ]) {
          expect(rule.values[a]).not.toBe(rule.values[b]);
        }
      }
    }
    // The shapes hint names row 3: a house and a triangle.
    expect(TUTORIAL_STEPS[1].puzzle.cells.slice(6, 8).map((c) => c.shape)).toEqual([4, 0]);
  });

  it('builds options as a bisection tree with the answer once', () => {
    for (const puzzle of puzzles) {
      const { options } = puzzle;
      expect(new Set(options.map(cellKey)).size).toBe(options.length);
      const varied = ATTRIBUTES.filter((a) => new Set(options.map((o) => o[a])).size > 1);
      expect(2 ** varied.length).toBe(options.length);
      for (const attribute of varied) {
        const values = options.map((o) => o[attribute]);
        const [x, y] = [...new Set(values)];
        expect(values.filter((v) => v === x)).toHaveLength(values.filter((v) => v === y).length);
      }
      // Every rule attribute is among the varied ones.
      for (const rule of puzzle.rules.filter((r) => r.kind !== 'constant')) {
        expect(varied).toContain(rule.attribute);
      }
    }
  });

  it('matches its rules, cells and explanations', () => {
    TUTORIAL_STEPS.filter((s) => s.puzzle).forEach((step) => {
      const { puzzle } = step;
      expect(puzzle.rules.map((r) => r.attribute)).toEqual(ATTRIBUTES);
      for (const rule of puzzle.rules) {
        expect(puzzle.cells.map((c) => c[rule.attribute])).toEqual(rule.values);
      }
      expect(puzzle.explanation).toBe(explainRules(puzzle));
      expect(step.ruleLines).toEqual(ruleLines(puzzle));
    });
    expect(TUTORIAL_STEPS[0].ruleLines).toEqual(['Number: one more shape each step']);
    expect(TUTORIAL_STEPS[1].puzzle.explanation).toBe(
      'Across each row: each row has a triangle, a dome and a house.'
    );
    expect(describeCell(TUTORIAL_STEPS[0].puzzle.cells[8])).toBe(
      'three medium light triangles pointing up'
    );
    expect(describeCell(TUTORIAL_STEPS[1].puzzle.cells[8])).toBe(
      'two medium mid-tone domes pointing up'
    );
  });

  it('tells the player what the scored game is like', () => {
    const game = TUTORIAL_STEPS[3].body;
    expect(game).toMatch(/time/);
    expect(game).toMatch(/1 mistake per level/);
    expect(game).toMatch(/new rule/i);
    expect(game).toMatch(/Practice/);
    expect(TUTORIAL_STEPS[2].body).toMatch(/1 to 8/);
    expect(TUTORIAL_STEPS[2].body).toMatch(/Check every feature/);
  });
});
