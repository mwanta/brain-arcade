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

/**
 * Edits that are too subtle to see at 160 px. Measured as the share of pixels whose grayscale
 * differs by 26/255 or more between the source and the lure, over 8 families x 8 random
 * surroundings x 2 variants for every edit. Anything whose smallest share fell below
 * MIN_VISIBLE_SHARE_MARGIN is listed here and never used by a single-edit lure (bins 1-3):
 * the spec asks for at least MIN_VISIBLE_SHARE (1.5%), and the margin covers surroundings that
 * were not sampled. Keyed by part: variant flips by type index, type changes as 'from>to'.
 * Re-measure and update this table if creatureArt.js changes (see lures.test.js).
 */
export const MIN_VISIBLE_SHARE = 0.015;
export const MIN_VISIBLE_SHARE_MARGIN = 0.016;
export const SUBTLE_VARIANT_FLIPS = {
  body: [0, 2, 3],
  back: [1, 2, 4],
  pattern: [0, 3],
  tail: [1],
  limbs: [4],
};
export const SUBTLE_TYPE_CHANGES = {
  back: ['1>4', '3>1', '3>4', '4>0', '4>1', '4>3'],
  pattern: ['3>0', '3>5', '5>3'],
  tail: ['0>1', '1>0', '1>2', '1>3', '2>3', '3>1', '3>2'],
  antennae: ['0>1', '0>3', '0>4', '1>0', '4>0', '4>3'],
  eyes: ['0>1', '1>0'],
};

/** True when flipping the variant of `part` of type `t` is too subtle to see. */
export function isSubtleVariantFlip(part, t) {
  return (SUBTLE_VARIANT_FLIPS[part] || []).includes(t);
}

/** True when changing `part` from type `from` to type `to` is too subtle to see. */
export function isSubtleTypeChange(part, from, to) {
  return (SUBTLE_TYPE_CHANGES[part] || []).includes(`${from}>${to}`);
}

const band100 = (bin) => BINS[bin].map((x) => Math.round(x * 100));

/** True when `d` (a distance) lies inside the band of `bin`. */
export function inBin(d, bin) {
  const [lo, hi] = band100(bin);
  const d100 = Math.round(d * 100);
  return d100 >= lo && d100 <= hi;
}

// Any other type, uniformly; the variant (count, tip, edge ...) is kept. With `visible`, types that
// would make a too-subtle edit are skipped; returns false when none is left.
function changeType(rng, parts, part, visible = false) {
  const [t, v] = parts[part];
  const targets = [];
  for (let k = 0; k < PART_TYPES[part].length; k++) {
    if (k !== t && !(visible && isSubtleTypeChange(part, t, k))) targets.push(k);
  }
  if (!targets.length) return false;
  parts[part] = [targets[rng.int(0, targets.length - 1)], v];
  return true;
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
 * Bins 1-3 never use an edit listed as too subtle to see (SUBTLE_*). Retries (with the same rng)
 * until the distance is inside the band.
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
      if (isSubtleVariantFlip(part, parts[part][0])) continue;
      parts[part] = [parts[part][0], 1 - parts[part][1]];
    } else if (bin === 2) {
      if (!changeType(rng, parts, BIN2_PARTS[rng.int(0, BIN2_PARTS.length - 1)], true)) continue;
    } else if (bin === 3) {
      if (!changeType(rng, parts, BIN3_PARTS[rng.int(0, BIN3_PARTS.length - 1)], true)) continue;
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
