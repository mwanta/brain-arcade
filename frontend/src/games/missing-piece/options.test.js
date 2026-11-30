import { describe, expect, it } from '@jest/globals';
import { createRng } from '../drift/random.js';
import { ATTRIBUTES, DOMAINS, cellKey, sameCell } from './attributes.js';
import { generateLevelPuzzles } from './generator.js';
import { alternativeGroups, buildOptions, fourWayAttributes } from './options.js';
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

// 900 puzzles per level from fixed run seeds.
const RUN_SEEDS = Array.from({ length: 300 }, (_, i) => i);
const SAMPLES = LEVELS.map((level) =>
  RUN_SEEDS.flatMap((seed) => generateLevelPuzzles(level, seed))
);

const variedAttributes = (puzzle) =>
  ATTRIBUTES.filter((a) => new Set(puzzle.options.map((o) => o[a])).size > 1);
const ruleOf = (puzzle, attribute) => puzzle.rules.find((r) => r.attribute === attribute);
const isRule = (puzzle, attribute) => ruleOf(puzzle, attribute).kind !== 'constant';

const valuesOf = (puzzle, attribute) => [...new Set(puzzle.options.map((o) => o[attribute]))];
const ways = (puzzle, attribute) => valuesOf(puzzle, attribute).length;
const ruleCount = (puzzle) => puzzle.rules.filter((r) => r.kind !== 'constant').length;

describe('buildOptions', () => {
  it('builds a split tree: every combination of the offered values, each equally often', () => {
    const problems = [];
    LEVELS.forEach((level, i) => {
      for (const puzzle of SAMPLES[i]) {
        const { options, answerIndex } = puzzle;
        const varied = variedAttributes(puzzle);
        const ok =
          options.length === level.optionCount &&
          new Set(options.map(cellKey)).size === options.length &&
          sameCell(options[answerIndex], puzzle.cells[8]) &&
          options.filter((o) => sameCell(o, puzzle.cells[8])).length === 1 &&
          // Two or four values per varied attribute, and n distinct options, means the options
          // are the full product, so every value appears in n / ways options.
          varied.every((a) => [2, 4].includes(ways(puzzle, a))) &&
          varied.reduce((n, a) => n * ways(puzzle, a), 1) === level.optionCount &&
          varied.every((a) =>
            valuesOf(puzzle, a).every(
              (v) =>
                options.filter((o) => o[a] === v).length === level.optionCount / ways(puzzle, a)
            )
          ) &&
          ATTRIBUTES.filter((a) => !varied.includes(a)).every((a) =>
            options.every((o) => o[a] === puzzle.cells[8][a])
          );
        if (!ok) problems.push(puzzle.id);
      }
    });
    expect(problems).toEqual([]);
  });

  it('never varies a constant, splitting rules four ways only when there are too few', () => {
    LEVELS.forEach((level, i) => {
      const k = Math.log2(level.optionCount);
      for (const puzzle of SAMPLES[i]) {
        const varied = variedAttributes(puzzle);
        expect(varied.every((a) => isRule(puzzle, a))).toBe(true);
        const plan = Object.fromEntries(puzzle.rules.map((r) => [r.attribute, r.kind]));
        const fourWay = varied.filter((a) => ways(puzzle, a) === 4);
        expect(fourWay).toEqual(fourWayAttributes(plan, level.optionCount));
        expect(fourWay.length > 0).toBe(ruleCount(puzzle) < k);
        // A count progression repeats the cell above or the one above that, so it splits four
        // ways only when it is the only rule.
        for (const a of fourWay) {
          if (a === 'count' && ruleOf(puzzle, a).kind === 'progression') {
            expect(ruleCount(puzzle)).toBe(1);
          }
        }
      }
    });
    // A constant is varied only when the rules cannot fill the tree.
    const lone = SAMPLES[0][0];
    const { varied } = buildOptions(lone.cells[8], lone, 8, createRng(3));
    expect(varied.filter((a) => !isRule(lone, a))).toHaveLength(1);
  });

  it('varies rule attributes first, leaving out a distribution when not all fit', () => {
    LEVELS.forEach((level, i) => {
      const k = Math.log2(level.optionCount);
      for (const puzzle of SAMPLES[i].slice(0, 60)) {
        const varied = variedAttributes(puzzle);
        const rules = ATTRIBUTES.filter((a) => isRule(puzzle, a));
        expect(varied.filter((a) => isRule(puzzle, a))).toHaveLength(Math.min(k, rules.length));
        const left = rules.filter((a) => !varied.includes(a));
        if (left.length && rules.some((a) => ruleOf(puzzle, a).kind === 'distribution')) {
          expect(left.map((a) => ruleOf(puzzle, a).kind)).toEqual(['distribution']);
        }
      }
    });
  });

  it('only offers believable near-misses', () => {
    const problems = [];
    for (const puzzle of SAMPLES.flat()) {
      const answer = puzzle.cells[8];
      for (const attribute of variedAttributes(puzzle).filter((a) => ways(puzzle, a) === 2)) {
        const rule = ruleOf(puzzle, attribute);
        const alternative = puzzle.options.find((o) => o[attribute] !== answer[attribute])[
          attribute
        ];
        const value = answer[attribute];
        let ok = DOMAINS[attribute].includes(alternative);
        if (rule.kind === 'progression') {
          const wrap = (v) => (attribute === 'rotation' ? (v + 4) % 4 : v);
          ok &&= [wrap(value - rule.step), wrap(value + rule.step)].includes(alternative);
        }
        if (rule.kind === 'arithmetic') ok &&= Math.abs(alternative - value) === 1;
        if (rule.kind === 'distribution' && !rule.values.includes(alternative)) {
          // A value the grid never shows is used only when the answer is not a visible cell.
          ok &&= !puzzle.cells.slice(0, 8).some((c) => sameCell(c, answer));
        }
        if (!ok) problems.push(`${puzzle.id} ${attribute}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('splits four ways into the row values plus one unseen, or four neighbouring values', () => {
    const problems = [];
    for (const puzzle of SAMPLES.flat()) {
      for (const attribute of variedAttributes(puzzle).filter((a) => ways(puzzle, a) === 4)) {
        const rule = ruleOf(puzzle, attribute);
        const values = valuesOf(puzzle, attribute).sort((a, b) => a - b);
        const domain = DOMAINS[attribute];
        let ok = values.includes(puzzle.cells[8][attribute]);
        if (rule.kind === 'distribution') {
          const set = [...new Set(rule.values)];
          ok &&= set.every((v) => values.includes(v));
          ok &&= values.filter((v) => !set.includes(v)).length === 1;
        } else {
          const start = domain.indexOf(values[0]);
          ok &&= values.every((v, j) => v === domain[start + j]);
        }
        if (!ok) problems.push(`${puzzle.id} ${attribute} ${values}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('chooses between seen and unseen distribution values', () => {
    const rule = { attribute: 'shape', kind: 'distribution', values: [0, 1, 2, 1, 2, 0, 2, 0, 1] };
    const answer = { shape: 1, count: 1, size: 0, shade: 0, rotation: 0 };
    const novel = Array(8).fill({ ...answer, count: 2 });
    expect(alternativeGroups(rule, answer, novel)).toEqual([
      [0, 2],
      [3, 4],
    ]);
    expect(alternativeGroups(rule, answer, [answer, ...novel.slice(1)])).toEqual([[0, 2]]);
  });

  it('rejects option counts that are not a power of two', () => {
    const puzzle = SAMPLES[0][0];
    expect(() => buildOptions(puzzle.cells[8], puzzle, 6, createRng(1))).toThrow('power of two');
  });
});

// Leak checks. Each heuristic scores the options; the chosen option is the best score, and a tie
// between t options containing the answer earns 1/t.
function credit(scores, answerIndex) {
  const best = Math.max(...scores);
  const top = scores.flatMap((s, i) => (Math.abs(s - best) < 1e-9 ? [i] : []));
  return top.includes(answerIndex) ? 1 / top.length : 0;
}
const average = (puzzles, heuristic) =>
  puzzles.reduce((sum, p) => sum + credit(heuristic(p), p.answerIndex), 0) / puzzles.length;

const RANGE = { count: 3, size: 2, shade: 4 };
function distance(a, b) {
  return ATTRIBUTES.reduce((sum, attribute) => {
    const d = Math.abs(a[attribute] - b[attribute]);
    if (attribute === 'shape') return sum + (d === 0 ? 0 : 1);
    if (attribute === 'rotation') return sum + Math.min(d, 4 - d) / 2;
    return sum + d / RANGE[attribute];
  }, 0);
}
const frequency = (puzzle, option) =>
  ATTRIBUTES.reduce(
    (sum, a) => sum + puzzle.cells.slice(0, 8).filter((c) => c[a] === option[a]).length,
    0
  );

const OPTION_ONLY = {
  'per-attribute mode': (p) =>
    p.options.map((o) =>
      ATTRIBUTES.reduce((sum, a) => sum + p.options.filter((q) => q[a] === o[a]).length, 0)
    ),
  'most central option': (p) =>
    p.options.map((o) => -p.options.reduce((sum, q) => sum + distance(o, q), 0)),
  'odd one out': (p) =>
    p.options.map((o) => Math.min(...p.options.filter((q) => q !== o).map((q) => distance(o, q)))),
};
const OPTION_VALUES = {
  'highest values': (p) => p.options.map((o) => ATTRIBUTES.reduce((s, a) => s + o[a], 0)),
  'lowest values': (p) => p.options.map((o) => -ATTRIBUTES.reduce((s, a) => s + o[a], 0)),
  'most extreme values': (p) =>
    p.options.map((o) =>
      ATTRIBUTES.reduce((s, a) => {
        const domain = DOMAINS[a];
        return s + Math.abs(o[a] - (domain[0] + domain[domain.length - 1]) / 2) / domain.length;
      }, 0)
    ),
  'most middling values': (p) => OPTION_VALUES['most extreme values'](p).map((s) => -s),
};
const GRID_AWARE = {
  'most frequent values': (p) => p.options.map((o) => frequency(p, o)),
  'least frequent values': (p) => p.options.map((o) => -frequency(p, o)),
  'matches a visible cell': (p) =>
    p.options.map((o) => (p.cells.slice(0, 8).some((c) => sameCell(c, o)) ? 1 : 0)),
  'matches the most visible cells': (p) =>
    p.options.map((o) => p.cells.slice(0, 8).filter((c) => sameCell(c, o)).length),
  'nearest to a row-3 neighbour': (p) =>
    p.options.map((o) => -Math.min(distance(o, p.cells[6]), distance(o, p.cells[7]))),
  'nearest to both row-3 neighbours': (p) =>
    p.options.map((o) => -(distance(o, p.cells[6]) + distance(o, p.cells[7]))),
  // Exploits the generator's own rule that the answer is never the single rarest option.
  'never the rarest option': (p) => {
    const totals = p.options.map((o) => frequency(p, o));
    const lowest = Math.min(...totals);
    const single = totals.filter((t) => t === lowest).length === 1;
    return totals.map((t) => (single && t === lowest ? -1 : 0));
  },
};

describe('options give nothing away', () => {
  it('scores option-only heuristics at chance (1/n + 0.03) on every level', () => {
    LEVELS.forEach((level, i) => {
      for (const [name, heuristic] of Object.entries(OPTION_ONLY)) {
        const score = average(SAMPLES[i], heuristic);
        expect({
          level: level.levelNumber,
          name,
          ok: score <= 1 / level.optionCount + 0.03,
        }).toEqual({
          level: level.levelNumber,
          name,
          ok: true,
        });
      }
    });
  });

  it('keeps option values free of order clues (1/n + 0.05)', () => {
    LEVELS.forEach((level, i) => {
      for (const [name, heuristic] of Object.entries(OPTION_VALUES)) {
        const score = average(SAMPLES[i], heuristic);
        expect({
          level: level.levelNumber,
          name,
          score: Math.min(score, 1 / level.optionCount + 0.05),
        }).toEqual({ level: level.levelNumber, name, score });
      }
    });
  });

  it('makes each (answer, near-miss) pair as likely as the same pair reversed', () => {
    const counts = {};
    for (const puzzle of SAMPLES.flat()) {
      const answer = puzzle.cells[8];
      for (const attribute of variedAttributes(puzzle)) {
        if (!isRule(puzzle, attribute)) continue;
        const other = puzzle.options.find((o) => o[attribute] !== answer[attribute])[attribute];
        const key = `${attribute}:${answer[attribute]}>${other}`;
        counts[key] = (counts[key] ?? 0) + 1;
      }
    }
    const skewed = Object.entries(counts).filter(([key, n]) => {
      const [attribute, pair] = key.split(':');
      const [x, y] = pair.split('>');
      const reverse = counts[`${attribute}:${y}>${x}`] ?? 0;
      return Math.abs(n - reverse) > 3 * Math.sqrt(n + reverse) + 2;
    });
    expect(skewed).toEqual([]);
  });

  it('keeps shallow grid heuristics within 1/2^r + 0.04, r = varied rule attributes', () => {
    LEVELS.forEach((level, i) => {
      const r = Math.min(level.ruleCount, Math.log2(level.optionCount));
      const bound = 1 / 2 ** r + 0.04;
      for (const [name, heuristic] of Object.entries(GRID_AWARE)) {
        const score = average(SAMPLES[i], heuristic);
        expect({ level: level.levelNumber, name, score: Math.min(score, bound) }).toEqual({
          level: level.levelNumber,
          name,
          score,
        });
      }
    });
  });
});

// Fixed-position copying: 'pick the option that equals (or is nearest to) cell p' for every
// visible position p. Levels 1-2 get a larger sample because their bounds sit near 1/2.
const LARGE = [0, 1].map((i) =>
  Array.from({ length: 1000 }, (_, seed) => generateLevelPuzzles(LEVELS[i], 5000 + seed)).flat()
);
const copySample = (i) => (i < 2 ? LARGE[i] : SAMPLES[i]);
const POSITIONS = [0, 1, 2, 3, 4, 5, 6, 7];

/*
 * Why some levels cannot reach 1/2^r for copying. A distribution's answer value shows once in
 * row 1 and once in row 2, in each of those six cells a third of the time (the least a value
 * shown once per row can manage; see DISTRIBUTION_WEIGHTS). Copying cell p on that attribute:
 * - two-way split: a seen near-miss sits on cell p a third of the time too, giving
 *   1/3 + 1/2 * 1/3 = 1/2, but an unseen one never does, giving 1/3 + 1/2 * 2/3 = 2/3; with
 *   each half the time, 7/12;
 * - four-way split (the row's three values and an unseen one): exactly 1/3.
 * Exact copies only matter while the answer itself repeats a visible cell, which happens only
 * with a single rule: 1/3 for a lone distribution (level 2). A lone count progression (level 1)
 * has two row starts, so its answer repeats cell 2 or cell 5, half the time each.
 * Nearest copies: each varied distribution contributes 7/12 (two-way) or 1/3 (four-way), and
 * every other varied rule 1/2. The tolerance stays +0.04 as everywhere else.
 */
function nearestCopyFloor(puzzles) {
  const floors = puzzles.map((p) =>
    variedAttributes(p).reduce((f, a) => {
      const kind = ruleOf(p, a).kind;
      if (kind === 'constant') return f;
      if (kind === 'distribution') return f * (ways(p, a) === 4 ? 1 / 3 : 7 / 12);
      return f / 2;
    }, 1)
  );
  return floors.reduce((a, b) => a + b, 0) / floors.length;
}

describe('copying a fixed cell gives nothing away', () => {
  it('makes P(answer equals cell p) at most 1/2^r + 0.04 for every position', () => {
    LEVELS.forEach((level, i) => {
      const r = Math.min(level.ruleCount, Math.log2(level.optionCount));
      const puzzles = copySample(i);
      for (const p of POSITIONS) {
        const share =
          puzzles.filter((z) => sameCell(z.cells[p], z.cells[8])).length / puzzles.length;
        expect({ level: level.levelNumber, p, share: Math.min(share, 1 / 2 ** r + 0.04) }).toEqual({
          level: level.levelNumber,
          p,
          share,
        });
      }
    });
  });

  it("keeps 'pick the copy of cell p' at 1/2^r + 0.04 (1/3 + 0.04 for a lone distribution)", () => {
    LEVELS.forEach((level, i) => {
      const r = Math.min(level.ruleCount, Math.log2(level.optionCount));
      const loneDistribution = level.mix.length === 1 && level.mix[0] === 'distribution';
      const bound = (loneDistribution ? 1 / 3 : 1 / 2 ** r) + 0.04;
      for (const p of POSITIONS) {
        const score = average(copySample(i), (z) =>
          z.options.map((o) => (sameCell(o, z.cells[p]) ? 1 : 0))
        );
        expect({ level: level.levelNumber, p, score: Math.min(score, bound) }).toEqual({
          level: level.levelNumber,
          p,
          score,
        });
      }
    });
  });

  it("keeps 'pick the option nearest cell p' within the copy floor + 0.04", () => {
    LEVELS.forEach((level, i) => {
      const puzzles = copySample(i);
      const bound = nearestCopyFloor(puzzles) + 0.04;
      for (const p of POSITIONS) {
        const score = average(puzzles, (z) => z.options.map((o) => -distance(o, z.cells[p])));
        expect({ level: level.levelNumber, p, score: Math.min(score, bound) }).toEqual({
          level: level.levelNumber,
          p,
          score,
        });
      }
    });
  });
});

// Shortcut guesses that use the grid but no rule, as in the puzzle report: copying a cell,
// carrying on a line through the gap (two equal cells on it), or counting values.
const similarity = (a, b) => ATTRIBUTES.filter((x) => a[x] === b[x]).length;
const carryOn = (z, lines) =>
  z.options.map((o) =>
    lines.reduce(
      (sum, [i, j]) =>
        sum +
        ATTRIBUTES.filter((a) => z.cells[i][a] === z.cells[j][a] && o[a] === z.cells[i][a]).length,
      0
    )
  );
const SHORTCUTS = {
  'copy the left cell': (z) => z.options.map((o) => similarity(o, z.cells[7])),
  'copy both neighbours': (z) =>
    z.options.map((o) => similarity(o, z.cells[7]) + similarity(o, z.cells[5])),
  'carry on the diagonal': (z) => carryOn(z, [[0, 4]]),
  'carry on the anti-diagonal': (z) => carryOn(z, [[1, 3]]),
  'carry on the column': (z) => carryOn(z, [[2, 5]]),
  'carry on any line': (z) =>
    carryOn(z, [
      [0, 4],
      [1, 3],
      [2, 5],
    ]),
  'values never shown': (z) =>
    z.options.map(
      (o) => ATTRIBUTES.filter((a) => !z.cells.slice(0, 8).some((c) => c[a] === o[a])).length
    ),
  ...Object.fromEntries(
    [0, 1, 2, 3, 4, 5].map((p) => [
      `copy cell ${p}`,
      (z) => z.options.map((o) => similarity(o, z.cells[p])),
    ])
  ),
  ...GRID_AWARE,
};

describe('shortcut guesses', () => {
  // "Avoid the cells of row 3" is left out: every feature a rule changes differs along a row,
  // so it uses the rules, like the report's partial-rule strategies.
  it('stay within chance + 0.10 on every level', () => {
    LEVELS.forEach((level, i) => {
      const bound = 1 / level.optionCount + 0.1;
      for (const [name, heuristic] of Object.entries(SHORTCUTS)) {
        const score = average(copySample(i), heuristic);
        expect({ level: level.levelNumber, name, score: Math.min(score, bound) }).toEqual({
          level: level.levelNumber,
          name,
          score,
        });
      }
    });
  });

  it('sit near the bound on levels 1 and 2 because of floors the rules set', () => {
    // Level 1: a count progression has only two row starts, so the answer's count is always the
    // count of cell 2 or cell 5, and one of "copy cell 2" and "copy the cell above" finds it at
    // least half the time on those puzzles (a third of the level). Rotation and shade make up
    // for it (FOUR_WAY_ROW_THREE), but no row 3 can take the level below about 0.32.
    const counts = LARGE[0].filter((z) => ruleOf(z, 'count').kind === 'progression');
    expect(counts.length).toBeGreaterThan(900);
    expect(
      counts.every((z) => [z.cells[2].count, z.cells[5].count].includes(z.cells[8].count))
    ).toBe(true);
    // Level 2: the lone distribution's value sits in each cell of rows 1-2 a third of the time,
    // and its four options hold all three row values, so copying any one cell scores 1/3.
    for (const p of [0, 1, 2, 3, 4, 5]) {
      const share =
        LARGE[1].filter((z) => {
          const { attribute } = z.rules.find((r) => r.kind === 'distribution');
          return z.cells[p][attribute] === z.cells[8][attribute];
        }).length / LARGE[1].length;
      expect(Math.abs(share - 1 / 3)).toBeLessThan(0.04);
    }
  });

  it('puts the answer on each value of a four-way split equally often', () => {
    const groups = {};
    for (const puzzle of SAMPLES.flat()) {
      for (const a of variedAttributes(puzzle).filter((x) => ways(puzzle, x) === 4)) {
        const key = `${a}:${ruleOf(puzzle, a).kind}:${valuesOf(puzzle, a).sort()}`;
        groups[key] ??= {};
        groups[key][puzzle.cells[8][a]] = (groups[key][puzzle.cells[8][a]] ?? 0) + 1;
      }
    }
    const skewed = Object.entries(groups).filter(([key, byValue]) => {
      const values = key.split(':')[2].split(',');
      const n = values.reduce((s, v) => s + (byValue[v] ?? 0), 0);
      const sigma = Math.sqrt(n * (1 / 4) * (3 / 4));
      return values.some((v) => Math.abs((byValue[v] ?? 0) - n / 4) > 3 * sigma + 2);
    });
    expect(Object.keys(groups).length).toBeGreaterThan(5);
    expect(skewed).toEqual([]);
  });
});
