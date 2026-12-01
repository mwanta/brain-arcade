/**
 * Lookalikes lures: near-twins of a source creature, in five similarity bins (1 = closest).
 */
import { PARTS, PART_TYPES, toVector, vectorDistance100 } from './creatures.js';

// Distance bands per bin (inclusive). Every band is below LURE_MAX, and new creatures keep at
// least NEW_MIN from everything earlier, so nothing sits on the borderline between the two.
export const BINS = { 5: [2.9, 3.4], 4: [1.6, 2.3], 3: [1.0, 1.2], 2: [0.7, 0.9], 1: [0.28, 0.48] };
export const NEW_MIN = 4.5;
export const LURE_MAX = 3.5;

export const LARGE_PARTS = ['body', 'back', 'pattern'];
const BIN3_PARTS = ['body', 'back', 'pattern', 'tail', 'limbs'];
const BIN2_PARTS = ['antennae', 'eyes', 'mouth'];

const band100 = (bin) => BINS[bin].map((x) => Math.round(x * 100));

/** True when `d` (a distance) lies inside the band of `bin`. */
export function inBin(d, bin) {
  const [lo, hi] = band100(bin);
  const d100 = Math.round(d * 100);
  return d100 >= lo && d100 <= hi;
}

function changeType(rng, parts, part) {
  const [t, v] = parts[part];
  const count = PART_TYPES[part].length;
  // Any other type, uniformly; the variant (count, tip, edge ...) is kept.
  let next = rng.int(0, count - 2);
  if (next >= t) next += 1;
  parts[part] = [next, v];
}

function pickDistinct(rng, pool, n) {
  return rng.shuffle(pool).slice(0, n);
}

/**
 * A creature of the same family as `source` whose distance from it lies inside BINS[bin].
 *  - bin 5: three part types change, at least one of body/back/pattern
 *  - bin 4: two part types change
 *  - bin 3: one type of body/back/pattern/tail/limbs
 *  - bin 2: one type of antennae/eyes/mouth
 *  - bin 1: one variant of any part
 * Retries (with the same rng) until the distance is inside the band.
 */
export function makeLure(rng, source, bin) {
  if (!BINS[bin]) throw new Error(`Unknown lure bin ${bin}`);
  const [lo, hi] = band100(bin);
  const src = toVector(source);
  for (let attempt = 0; attempt < 200; attempt++) {
    const parts = {};
    for (const p of PARTS) parts[p] = [...source.parts[p]];
    if (bin === 1) {
      const part = PARTS[rng.int(0, PARTS.length - 1)];
      parts[part] = [parts[part][0], 1 - parts[part][1]];
    } else if (bin === 2) {
      changeType(rng, parts, BIN2_PARTS[rng.int(0, BIN2_PARTS.length - 1)]);
    } else if (bin === 3) {
      changeType(rng, parts, BIN3_PARTS[rng.int(0, BIN3_PARTS.length - 1)]);
    } else if (bin === 4) {
      for (const p of pickDistinct(rng, PARTS, 2)) changeType(rng, parts, p);
    } else {
      const chosen = pickDistinct(rng, PARTS, 3);
      if (!chosen.some((p) => LARGE_PARTS.includes(p))) continue;
      for (const p of chosen) changeType(rng, parts, p);
    }
    const lure = { family: source.family, parts };
    const d = vectorDistance100(src, toVector(lure));
    if (d >= lo && d <= hi) return lure;
  }
  throw new Error(`No bin ${bin} lure found`);
}

/** The bin whose band contains distance d, or null. */
export function binOf(d) {
  for (const bin of [1, 2, 3, 4, 5]) if (inBin(d, bin)) return bin;
  return null;
}
