import { createRng } from '../drift/random.js';
import { PARTS, PART_TYPES, randomCreature } from './creatures.js';
import {
  MIN_VISIBLE_SHARE,
  MIN_VISIBLE_SHARE_MARGIN,
  SUBTLE_TYPE_CHANGES,
  SUBTLE_VARIANT_FLIPS,
  isSubtleTypeChange,
  isSubtleVariantFlip,
  makeLure,
} from './lures.js';

const ALL_FAMILIES = [0, 1, 2, 3, 4, 5, 6, 7];

describe('lure visibility (spec section 2: at least 1.5% of pixels differ at 160 px)', () => {
  test('the subtle-edit tables only name real parts and types, and leave something to use', () => {
    expect(MIN_VISIBLE_SHARE_MARGIN).toBeGreaterThan(MIN_VISIBLE_SHARE);
    for (const [part, types] of Object.entries(SUBTLE_VARIANT_FLIPS)) {
      expect(PARTS).toContain(part);
      for (const t of types) expect(t).toBeLessThan(PART_TYPES[part].length);
      // Bin 1 needs at least one flippable part type somewhere.
      expect(types.length).toBeLessThan(PART_TYPES[part].length);
    }
    for (const [part, changes] of Object.entries(SUBTLE_TYPE_CHANGES)) {
      expect(PARTS).toContain(part);
      for (const change of changes) {
        const [from, to] = change.split('>').map(Number);
        expect(from).not.toBe(to);
        expect(Math.max(from, to)).toBeLessThan(PART_TYPES[part].length);
      }
      // Every source type keeps at least one visible type change.
      for (let from = 0; from < PART_TYPES[part].length; from++) {
        const open = PART_TYPES[part].filter(
          (_, to) => to !== from && !isSubtleTypeChange(part, from, to)
        );
        expect(open.length).toBeGreaterThan(0);
      }
    }
  });

  test('single-edit lures (bins 1-3) never use an edit listed as too subtle', () => {
    const rng = createRng(2026);
    const seen = { 1: new Set(), 2: new Set(), 3: new Set() };
    for (let n = 0; n < 1500; n++) {
      const source = randomCreature(rng, { families: ALL_FAMILIES });
      for (const bin of [1, 2, 3]) {
        const lure = makeLure(rng, source, bin);
        const changed = PARTS.filter(
          (p) => source.parts[p][0] !== lure.parts[p][0] || source.parts[p][1] !== lure.parts[p][1]
        );
        expect(changed).toHaveLength(1);
        const part = changed[0];
        const [t, v] = source.parts[part];
        const [t2, v2] = lure.parts[part];
        if (bin === 1) {
          expect(t2).toBe(t);
          expect(v2).toBe(1 - v);
          expect(isSubtleVariantFlip(part, t)).toBe(false);
        } else {
          expect(isSubtleTypeChange(part, t, t2)).toBe(false);
        }
        seen[bin].add(part);
      }
    }
    // The filter leaves every part reachable except where all its flips are too subtle.
    expect(seen[1].size).toBeGreaterThanOrEqual(6);
    expect(seen[3].size).toBe(5);
    expect(seen[2].size).toBe(3);
  });
});
