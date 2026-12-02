import { createRng } from '../drift/random.js';
import { ART_CACHE_SIZE, artCacheSize, creatureShapes } from './creatureArt.js';
import {
  FAMILIES,
  PARTS,
  PART_TYPES,
  WEIGHTS,
  decode,
  describe as describeCreature,
  diffParts,
  distance,
  encode,
  randomCreature,
} from './creatures.js';
import { BINS, LARGE_PARTS, LURE_MAX, NEW_MIN, inBin, makeLure } from './lures.js';

const ALL_FAMILIES = FAMILIES.map((f) => f.id);

describe('creatures', () => {
  test('catalog sizes follow the spec', () => {
    expect(FAMILIES).toHaveLength(8);
    expect(PARTS).toEqual([
      'body',
      'back',
      'pattern',
      'tail',
      'limbs',
      'antennae',
      'eyes',
      'mouth',
    ]);
    expect(PARTS.map((p) => PART_TYPES[p].length)).toEqual([4, 5, 6, 6, 5, 6, 5, 5]);
    expect(WEIGHTS).toEqual({
      body: 1.2,
      back: 1.2,
      pattern: 1.1,
      tail: 1.0,
      limbs: 1.0,
      antennae: 0.9,
      eyes: 0.8,
      mouth: 0.7,
    });
  });

  test('encode and decode round-trip; codes have the documented shape', () => {
    const rng = createRng(5);
    for (let i = 0; i < 200; i++) {
      const c = randomCreature(rng, { families: ALL_FAMILIES });
      const code = encode(c);
      expect(code).toMatch(/^1-\d{17}$/);
      expect(decode(code)).toEqual(c);
    }
    expect(() => decode('nope')).toThrow();
  });

  test('distance: family 3.0, type weight, variant 0.4 of the weight, symmetric', () => {
    const rng = createRng(6);
    const a = randomCreature(rng, { families: [0] });
    expect(distance(a, a)).toBe(0);
    const b = structuredClone(a);
    b.family = 1;
    expect(distance(a, b)).toBe(3);
    const c = structuredClone(a);
    c.parts.tail = [(a.parts.tail[0] + 1) % 6, a.parts.tail[1]];
    expect(distance(a, c)).toBe(1);
    const d = structuredClone(a);
    d.parts.body = [a.parts.body[0], 1 - a.parts.body[1]];
    expect(distance(a, d)).toBeCloseTo(0.48, 10);
    expect(distance(c, d)).toBe(distance(d, c));
  });

  test('describe and diffParts name what changed', () => {
    const rng = createRng(7);
    const a = randomCreature(rng, { families: [0] });
    expect(describeCreature(a)).toMatch(new RegExp(`^${FAMILIES[0].name}: .*\.$`));
    const b = makeLure(rng, a, 3);
    const diff = diffParts(a, b);
    expect(diff).toHaveLength(1);
    expect(diff[0].kind).toBe('type');
    expect(diff[0].from).not.toBe(diff[0].to);
  });

  test('art: at most 40 shapes, a box per part, memoised with an LRU cap', () => {
    const rng = createRng(8);
    for (let i = 0; i < ART_CACHE_SIZE + 20; i++) {
      const c = randomCreature(rng, { families: ALL_FAMILIES });
      const art = creatureShapes(c);
      expect(art.shapes.length).toBeLessThanOrEqual(40);
      expect(art.viewBox).toBe('0 0 200 200');
      for (const p of PARTS)
        expect(art.boxes[p]).toEqual(expect.objectContaining({ w: expect.any(Number) }));
      expect(creatureShapes(c)).toBe(art);
    }
    expect(artCacheSize()).toBeLessThanOrEqual(ART_CACHE_SIZE);
  });
});

describe('lures', () => {
  test('every bin lands inside its band, in the same family', () => {
    const rng = createRng(9);
    for (let n = 0; n < 150; n++) {
      const source = randomCreature(rng, { families: ALL_FAMILIES });
      for (const bin of [1, 2, 3, 4, 5]) {
        const lure = makeLure(rng, source, bin);
        const d = distance(source, lure);
        expect(lure.family).toBe(source.family);
        expect(inBin(d, bin)).toBe(true);
        expect(d).toBeLessThanOrEqual(LURE_MAX);
        expect(d).toBeGreaterThanOrEqual(BINS[bin][0] - 1e-9);
        expect(d).toBeLessThanOrEqual(BINS[bin][1] + 1e-9);
      }
    }
  });

  test('bin recipes: part counts and which parts change', () => {
    const rng = createRng(10);
    for (let n = 0; n < 100; n++) {
      const s = randomCreature(rng, { families: ALL_FAMILIES });
      const typeChanges = (bin) =>
        diffParts(s, makeLure(rng, s, bin)).filter((x) => x.kind === 'type');
      expect(typeChanges(5)).toHaveLength(3);
      expect(typeChanges(5).some((x) => LARGE_PARTS.includes(x.part))).toBe(true);
      expect(typeChanges(4)).toHaveLength(2);
      const b3 = typeChanges(3);
      expect(b3).toHaveLength(1);
      expect(['body', 'back', 'pattern', 'tail', 'limbs']).toContain(b3[0].part);
      const b2 = typeChanges(2);
      expect(b2).toHaveLength(1);
      expect(['antennae', 'eyes', 'mouth']).toContain(b2[0].part);
      const b1 = diffParts(s, makeLure(rng, s, 1));
      expect(b1).toHaveLength(1);
      expect(b1[0].kind).toBe('variant');
    }
  });

  test('constants: nothing can sit between LURE_MAX and NEW_MIN', () => {
    expect(NEW_MIN).toBe(4.5);
    expect(LURE_MAX).toBe(3.5);
    for (const [, hi] of Object.values(BINS)) expect(hi).toBeLessThan(LURE_MAX);
  });
});
