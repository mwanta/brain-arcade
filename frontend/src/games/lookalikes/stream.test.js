import { createRng } from '../drift/random.js';
import { distance } from './creatures.js';
import { LURE_MAX, NEW_MIN, inBin } from './lures.js';
import { levelResult } from './scoring.js';
import { LEVELS, levelChanges } from './settings.js';
import {
  buildLevel,
  createPracticeStream,
  label,
  levelSeed,
  seedTemplates,
  streamChecks,
} from './stream.js';

const RUNS = 100; // full 10-level runs, each from its own seed
const FAMILY_RUNS = 200; // for the aggregate family-balance and foil-position statistics

function buildRun(runSeed) {
  const history = [];
  return LEVELS.map((level) => {
    const built = buildLevel({ runSeed, level, history });
    const entry = { level, items: built.items, before: [...history] };
    for (const it of built.items) history.push(it.code);
    return entry;
  });
}

let runs;
beforeAll(() => {
  runs = Array.from({ length: FAMILY_RUNS }, (_, k) => buildRun(1000 + k));
});

describe('buildLevel', () => {
  test('same runSeed, level and history give the same items; other seeds differ', () => {
    const level = LEVELS[4];
    const a = buildLevel({ runSeed: 77, level, history: [] });
    const b = buildLevel({ runSeed: 77, level, history: [] });
    expect(b).toEqual(a);
    expect(buildLevel({ runSeed: 78, level, history: [] }).items.map((i) => i.code)).not.toEqual(
      a.items.map((i) => i.code)
    );
    expect(levelSeed(1, 2)).toBe(levelSeed(1, 2));
    expect(levelSeed(1, 2)).not.toBe(levelSeed(1, 3));
    expect(levelSeed(1, 2)).not.toBe(levelSeed(2, 2));
  });

  test('level sizes follow the table: repeats, lures, foils, totals', () => {
    let creatures = 0;
    let fresh = 0;
    let repeats = 0;
    let lures = 0;
    for (const { level, items } of runs[0]) {
      expect(items).toHaveLength(level.trialCount);
      expect(items.filter((i) => i.type === 'repeat')).toHaveLength(level.repeatCount);
      expect(items.filter((i) => i.type === 'lure')).toHaveLength(level.lureCount);
      expect(items.filter((i) => i.role === 'foil')).toHaveLength(4);
      expect(items.filter((i) => i.role === 'source')).toHaveLength(
        level.repeatCount + level.lureCount
      );
      const lureBins = items.filter((i) => i.type === 'lure').map((i) => i.bin);
      for (const b of lureBins) expect([level.lureBinMin, level.lureBinMax]).toContain(b);
      const close = lureBins.filter((b) => b === level.lureBinMin).length;
      if (level.lureBinMin === level.lureBinMax) expect(close).toBe(level.lureCount);
      else expect(close).toBe(level.closeLureCount);
      creatures += items.length;
      fresh += items.filter((i) => i.type === 'new').length;
      repeats += items.filter((i) => i.type === 'repeat').length;
      lures += items.filter((i) => i.type === 'lure').length;
    }
    expect([creatures, fresh, repeats, lures]).toEqual([240, 140, 48, 52]);
  });

  test('buildLevel is fast (median run under 30 ms per level)', () => {
    // Median of 10 full runs, so a load spike from parallel test files doesn't fail the budget.
    const perLevel = [];
    for (let s = 0; s < 10; s++) {
      const history = [];
      const t0 = performance.now();
      for (const level of LEVELS) {
        const { items } = buildLevel({ runSeed: 5000 + s, level, history });
        for (const it of items) history.push(it.code);
      }
      perLevel.push((performance.now() - t0) / LEVELS.length);
    }
    perLevel.sort((a, b) => a - b);
    expect((perLevel[4] + perLevel[5]) / 2).toBeLessThan(30);
  });
});

describe('labels and distances', () => {
  test('label() recomputes the expected answer of every item, over many seeded runs', () => {
    for (const run of runs.slice(0, RUNS)) {
      for (const { items, before } of run) {
        expect(label(items, before)).toEqual(items.map((i) => i.expected));
      }
    }
  });

  test('label() throws on a wrong expectation or an ambiguous creature', () => {
    const { items, before } = runs[0][3];
    const wrong = items.map((i) => ({ ...i }));
    const k = wrong.findIndex((i) => i.type === 'lure');
    wrong[k].expected = 'seen';
    expect(() => label(wrong, before)).toThrow();
    // A creature of this level that is also in the run's history is neither new nor a clean repeat.
    expect(() => label(items, [items[0].code])).toThrow();
  });

  test('zero near-twins: only a lure and its own source are ever closer than NEW_MIN', () => {
    for (const run of runs.slice(0, RUNS)) {
      const earlier = [];
      run.forEach(({ items }, li) => {
        for (const it of items) {
          for (const prev of earlier) {
            const d = distance(it.creature, prev.creature);
            if (d >= NEW_MIN) continue;
            // Anything this close must be the item's own source, in this level.
            expect(prev.li === li && it.ref === prev.index).toBe(true);
            expect(d === 0 ? 'repeat' : 'lure').toBe(it.type);
            expect(d).toBeLessThanOrEqual(LURE_MAX);
          }
          earlier.push({ li, index: it.index, creature: it.creature });
        }
      });
      expect(earlier).toHaveLength(240);
    }
  });

  test('every lure sits inside its bin band of its source; repeats are identical', () => {
    for (const run of runs.slice(0, RUNS)) {
      for (const { items } of run) {
        for (const it of items) {
          if (it.type === 'lure') {
            const src = items[it.ref - 1];
            expect(src.type).toBe('new');
            expect(src.creature.family).toBe(it.creature.family);
            expect(inBin(distance(src.creature, it.creature), it.bin)).toBe(true);
          } else if (it.type === 'repeat') {
            expect(it.code).toBe(items[it.ref - 1].code);
          }
        }
      }
    }
  });
});

describe('stream rules', () => {
  test('lags, opening, references, foils', () => {
    for (const run of runs.slice(0, 50)) {
      for (const { level, items } of run) {
        const refs = new Map();
        items.forEach((it, i) => {
          expect(it.index).toBe(i + 1);
          expect(it.eligible).toBe(it.index > level.lagMin);
          if (it.index <= level.lagMin) expect(it.type).toBe('new');
          expect(it.key).toContain(it.code);
          if (it.type === 'new') {
            expect(it.ref).toBeNull();
            expect(it.lag).toBeNull();
          } else {
            expect(it.lag).toBe(it.index - it.ref - 1);
            expect(it.lag).toBeGreaterThanOrEqual(Math.max(2, level.lagMin));
            expect(it.lag).toBeLessThanOrEqual(level.lagMax);
            expect(items[it.ref - 1].type).toBe('new');
            refs.set(it.ref, (refs.get(it.ref) ?? 0) + 1);
          }
        });
        for (const it of items) {
          if (it.role === 'source') expect(refs.get(it.index)).toBe(1);
          if (it.role === 'foil') expect(refs.has(it.index)).toBe(false);
        }
        expect(refs.size).toBe(level.repeatCount + level.lureCount);
        for (const n of refs.values()) expect(n).toBe(1);
      }
    }
  });

  test('thirds hold 30-60% new, no run of more than 4 identical answers', () => {
    for (const run of runs.slice(0, RUNS)) {
      for (const { level, items } of run) {
        const { thirds, maxRun } = streamChecks(items, level);
        for (const share of thirds) {
          expect(share).toBeGreaterThanOrEqual(0.3 - 1e-9);
          expect(share).toBeLessThanOrEqual(0.6 + 1e-9);
        }
        expect(maxRun).toBeLessThanOrEqual(4);
      }
    }
  });

  test('foils lean late', () => {
    let sum = 0;
    let n = 0;
    for (const run of runs) {
      for (const { level, items } of run) {
        for (const p of streamChecks(items, level).foilPositions) {
          sum += p;
          n += 1;
        }
      }
    }
    expect(n).toBe(FAMILY_RUNS * 40);
    expect(sum / n).toBeGreaterThan(0.6);
  });

  test('new items have a same-family creature nearby about as often as old items do', () => {
    const f = { newHits: 0, newCount: 0, oldHits: 0, oldCount: 0 };
    for (const run of runs) {
      for (const { level, items } of run) {
        const c = streamChecks(items, level).family;
        for (const k of Object.keys(f)) f[k] += c[k];
      }
    }
    const diff = f.newHits / f.newCount - f.oldHits / f.oldCount;
    expect(Math.abs(diff)).toBeLessThanOrEqual(0.1);
  });

  test('a level uses at most its family_count families', () => {
    for (const { level, items } of runs[1]) {
      expect(new Set(items.map((i) => i.creature.family)).size).toBeLessThanOrEqual(
        level.familyCount
      );
    }
  });
});

describe('players who ignore the creatures never pass', () => {
  const answers = (items, fn) =>
    items.map((it, i) => ({ response: fn(it, i), rtMs: 600, onsetMs: 0 }));

  test('single-button, alternating and random players slip more than max_errors on every level', () => {
    const rng = createRng(99);
    const pick = ['new', 'seen', 'lookalike'];
    const players = [
      () => 'new',
      () => 'seen',
      () => 'lookalike',
      (_, i) => pick[i % 3],
      () => pick[rng.int(0, 2)],
    ];
    for (const run of runs) {
      for (const { level, items } of run) {
        for (const p of players) {
          const result = levelResult(items, answers(items, p), level);
          expect(result.passed).toBe(false);
          expect(result.slips).toBeGreaterThan(level.maxErrors);
        }
      }
    }
  });
});

describe('seedTemplates', () => {
  test('rows regenerate the level streams at the default seed (20261201)', () => {
    const rows = seedTemplates();
    expect(rows).toHaveLength(240);
    expect(seedTemplates(20261201)).toEqual(rows);
    expect(Object.keys(rows[0]).sort()).toEqual(
      ['level_number', 'ref_trial', 'similarity', 'stimulus', 'trial_number', 'trial_type'].sort()
    );
    const history = [];
    for (const level of LEVELS) {
      const { items } = buildLevel({ runSeed: 20261201, level, history });
      const mine = rows.filter((r) => r.level_number === level.levelNumber);
      expect(mine.map((r) => r.stimulus)).toEqual(items.map((i) => i.code));
      expect(mine.map((r) => r.trial_type)).toEqual(items.map((i) => i.type));
      expect(mine.map((r) => r.ref_trial)).toEqual(items.map((i) => i.ref));
      expect(mine.map((r) => r.similarity)).toEqual(items.map((i) => i.bin));
      for (const it of items) history.push(it.code);
    }
  });
});

describe('createPracticeStream', () => {
  test('deterministic; lures use the target bin; lags stay in the window', () => {
    const opts = { lagMin: 2, lagMax: 6, families: [0, 1, 2, 3] };
    const a = createPracticeStream(11, opts);
    const b = createPracticeStream(11, opts);
    const seen = new Map();
    let lures = 0;
    for (let i = 1; i <= 120; i++) {
      const bin = 1 + (i % 5);
      const it = a.next(bin);
      expect(b.next(bin).code).toBe(it.code);
      seen.set(it.index, it);
      expect(it.expected).toBe({ new: 'new', repeat: 'seen', lure: 'lookalike' }[it.type]);
      if (it.type !== 'new') {
        expect(it.lag).toBeGreaterThanOrEqual(1);
        expect(it.lag).toBeLessThanOrEqual(6);
        const src = seen.get(it.ref);
        if (it.type === 'lure') {
          lures += 1;
          expect(it.bin).toBe(bin);
          expect(inBin(distance(src.creature, it.creature), it.bin)).toBe(true);
        } else {
          expect(it.code).toBe(src.code);
        }
      }
    }
    expect(lures).toBeGreaterThan(5);
  });
});

describe('levelChanges (intro card "Also changing" line)', () => {
  test('names every setting that changes besides the headline idea', () => {
    expect(levelChanges(null, LEVELS[0])).toEqual([]);
    expect(levelChanges(LEVELS[1], LEVELS[2])).toEqual([
      'no more three-part changes',
      '5 kinds of creature',
      '22 creatures',
      '3.5 s per creature',
    ]);
    expect(levelChanges(LEVELS[7], LEVELS[8])).toEqual([
      'more tiny tweaks',
      'up to 16 creatures between twins',
      '28 creatures',
    ]);
  });

  test('every level after the first either has a headline change or lists one', () => {
    for (let i = 1; i < LEVELS.length; i++) {
      const prev = LEVELS[i - 1];
      const level = LEVELS[i];
      const moved = ['lureBinMin', 'lureBinMax', 'closeLureCount', 'lagMax', 'familyCount'].some(
        (k) => prev[k] !== level[k]
      );
      expect(moved).toBe(true);
    }
  });
});
