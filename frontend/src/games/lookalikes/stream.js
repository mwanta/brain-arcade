/**
 * Lookalikes streams: each level is one stream of creatures, built from a seed.
 *
 * StreamItem = { index: 1..N, type: 'new'|'repeat'|'lure', role: 'source'|'foil'|null,
 *   creature, code, ref: index|null (the source's index), bin: 1..5|null, lag: number|null,
 *   eligible: boolean (index > lag_min), expected: 'new'|'seen'|'lookalike', key: string }
 *
 * Rules: every source is referenced exactly once (by a repeat or a lure) with a lag drawn from
 * [lag_min, lag_max] (lag = index - ref - 1); foils never return; the first lag_min items are new.
 * After the opening: each third of the level is 30-60% new, foils lean late, no run of more than
 * 4 identical answers, and new items have a same-family creature within lag_max as often as old
 * items do (within 0.10). Distances: a new creature is >= NEW_MIN from every earlier creature in
 * the run; a lure is >= NEW_MIN from all of them except its source.
 */
import { createRng } from '../drift/random.js';
import {
  codeToVector,
  encode,
  fromVector,
  randomCreature,
  toVector,
  vectorDistance100,
} from './creatures.js';
import { LURE_MAX, NEW_MIN, inBin, makeLure } from './lures.js';
import { EXPECTED } from './scoring.js';
import { LEVELS } from './settings.js';

export { LURE_MAX, NEW_MIN };

const NEW_MIN_100 = Math.round(NEW_MIN * 100);
const LURE_MAX_100 = Math.round(LURE_MAX * 100);
export const MAX_RUN = 4;
export const THIRD_SHARE = [0.3, 0.6];
// Chance that a level brings in one more family (beyond those of its opening) after the opening.
// Each such first appearance is a new item with no same-family creature before it, so this is
// capped to keep the family-balance rule (see streamChecks).
export const FAMILY_INTRO_CHANCE = 0.75;
export const SEED_RUN = 20261201;

/** Deterministic 32-bit hash of (runSeed, levelNumber). */
export function levelSeed(runSeed, levelNumber) {
  let h = Math.imul((runSeed >>> 0) ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  h ^= Math.imul((levelNumber >>> 0) + 0x632be5ab, 0xc2b2ae35) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

// ------------------------------------------------------------------------------ structure

const thirdOf = (i, n) => Math.floor((3 * (i - 1)) / n);

function newSharesByThird(isNew, n, lagMin) {
  const counts = [0, 0, 0];
  const news = [0, 0, 0];
  for (let i = lagMin + 1; i <= n; i++) {
    const k = thirdOf(i, n);
    counts[k] += 1;
    if (isNew(i)) news[k] += 1;
  }
  return counts.map((c, k) => (c ? news[k] / c : null));
}

function longestRun(answers, from) {
  let best = 0;
  let run = 0;
  for (let i = from; i < answers.length; i++) {
    run = i > from && answers[i] === answers[i - 1] ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

// One random layout of sources, foils and their returns (positions are 1-based), built pattern
// first: pick how many new items each third gets (inside the 30-60% band), place them, then
// match every return to an unused new item within its lag window.
const MAX_OLD_RUN = 6;
const LAG_WEIGHT = 2;
const BALANCED_PAIRS = 2;
const MATCHINGS = 6;
const SWAP_TRIES = 300;

function thirdCounts(rng, sizes, total) {
  const ranges = sizes.map((c) => [
    Math.ceil(THIRD_SHARE[0] * c - 1e-9),
    Math.floor(THIRD_SHARE[1] * c + 1e-9),
  ]);
  const options = [];
  for (let a = ranges[0][0]; a <= ranges[0][1]; a++) {
    for (let b = ranges[1][0]; b <= ranges[1][1]; b++) {
      const c = total - a - b;
      if (c >= ranges[2][0] && c <= ranges[2][1]) options.push([a, b, c]);
    }
  }
  if (!options.length) return null;
  // The evenest split of the new items over the thirds (random among ties), so no stretch of the
  // level is thinner in new items than the rest and the index says little about old versus new.
  const spread = (o) => {
    const shares = o.map((c, k) => c / sizes[k]);
    const mean = shares.reduce((a, b) => a + b, 0) / shares.length;
    return shares.reduce((a, b) => a + (b - mean) ** 2, 0);
  };
  const best = Math.min(...options.map(spread));
  return rng.pick(options.filter((o) => spread(o) <= best + 1e-9));
}

function tryStructure(rng, L) {
  const n = L.trialCount;
  const sCount = L.repeatCount + L.lureCount;
  const { lagMin, lagMax } = L;
  const isNew = new Array(n + 1).fill(false);
  for (let i = 1; i <= Math.min(n, lagMin + 1); i++) isNew[i] = true; // nothing can return yet
  const cells = [[], [], []];
  for (let i = lagMin + 1; i <= n; i++) cells[thirdOf(i, n)].push(i);
  const counts = thirdCounts(
    rng,
    cells.map((c) => c.length),
    n - sCount - lagMin
  );
  if (!counts) return null;
  for (let k = 0; k < 3; k++) {
    const forced = cells[k].filter((i) => isNew[i]).length;
    const free = cells[k].filter((i) => !isNew[i]);
    const extra = counts[k] - forced;
    if (extra < 0 || extra > free.length) return null;
    for (const i of rng.shuffle(free).slice(0, extra)) isNew[i] = true;
  }
  // Runs: no more than 4 new in a row after the opening; long runs of returns are also avoided
  // (their Seen/Lookalike mix is checked once the types are chosen).
  let runNew = 0;
  let runOld = 0;
  for (let i = lagMin + 1; i <= n; i++) {
    runNew = isNew[i] ? runNew + 1 : 0;
    runOld = isNew[i] ? 0 : runOld + 1;
    if (runNew > MAX_RUN || runOld > MAX_OLD_RUN) return null;
  }
  // Which old item returns which source is the only thing chosen by lag: the positions of old and
  // new above are never filtered, so the index tells nothing, but among the matchings that fit
  // those positions the one with the flattest lags is kept.
  let best = null;
  let bestScore = Infinity;
  for (let k = 0; k < MATCHINGS; k++) {
    const m = matchReturns(rng, isNew, L);
    if (!m) return null; // no matching exists for this layout, whatever the order tried
    const score = flattenLags(rng, m, L);
    if (score < bestScore) {
      best = m;
      bestScore = score;
    }
  }
  return best;
}

// Matches every return to a source inside its lag window. A proper matching (augmenting paths)
// finds one whenever one exists. Each return tries its sources in a random order that favours
// longer lags. -> { kind, ref } or null
function matchReturns(rng, isNew, L) {
  const n = L.trialCount;
  const { lagMin, lagMax } = L;
  const kind = new Array(n + 1).fill(null);
  const ref = new Array(n + 1).fill(null);
  const owner = new Array(n + 1).fill(0); // source index -> the return that holds it
  const order = new Array(n + 1).fill(null);
  for (let j = 1; j <= n; j++) {
    if (isNew[j]) continue;
    const keyed = [];
    for (let i = Math.max(1, j - lagMax - 1); i <= j - lagMin - 1; i++) {
      if (isNew[i]) keyed.push([-Math.log(1 - rng.next()) / (j - i - lagMin) ** LAG_WEIGHT, i]);
    }
    order[j] = keyed.sort((x, y) => x[0] - y[0]).map((e) => e[1]);
  }
  const augment = (j, seen) => {
    for (const i of order[j]) {
      if (seen[i]) continue;
      seen[i] = true;
      if (!owner[i] || augment(owner[i], seen)) {
        owner[i] = j;
        return true;
      }
    }
    return false;
  };
  for (let j = 1; j <= n; j++) {
    if (isNew[j]) continue;
    if (!augment(j, new Array(n + 1).fill(false))) return null;
  }
  const used = new Array(n + 1).fill(false);
  for (let i = 1; i <= n; i++) {
    if (!owner[i]) continue;
    used[i] = true;
    kind[owner[i]] = 'old';
    ref[owner[i]] = i;
  }
  for (let i = 1; i <= n; i++) if (isNew[i]) kind[i] = used[i] ? 'source' : 'foil';
  return { kind, ref };
}

// Swaps the sources of two returns whenever both stay inside their lag windows and the lags get
// flatter (random pairs, a fixed number of tries). Only the matching changes, never the positions.
// -> the unevenness after the swaps
function flattenLags(rng, m, L) {
  const returns = [];
  for (let j = 1; j <= L.trialCount; j++) if (m.kind[j] === 'old') returns.push(j);
  const ok = (j, i) => j - i - 1 >= L.lagMin && j - i - 1 <= L.lagMax;
  let score = lagUnevenness(m, L);
  for (let t = 0; t < SWAP_TRIES && score > 0; t++) {
    const a = returns[rng.int(0, returns.length - 1)];
    const b = returns[rng.int(0, returns.length - 1)];
    if (a === b || !ok(a, m.ref[b]) || !ok(b, m.ref[a])) continue;
    [m.ref[a], m.ref[b]] = [m.ref[b], m.ref[a]];
    const next = lagUnevenness(m, L);
    if (next <= score) score = next;
    else [m.ref[a], m.ref[b]] = [m.ref[b], m.ref[a]];
  }
  return score;
}

// How far a layout's lags are from uniform over [lagMin, lagMax] (lower is flatter): the sorted
// lags against the evenly spaced quantiles of the range. Unlike a histogram score this also keeps
// pulling short lags upward when the layout cannot reach the longest ones.
function lagUnevenness(s, L) {
  const lags = [];
  for (let j = 1; j <= L.trialCount; j++) if (s.kind[j] === 'old') lags.push(j - s.ref[j] - 1);
  lags.sort((x, y) => x - y);
  const span = L.lagMax - L.lagMin + 1;
  return lags.reduce((sum, lag, k) => {
    const q = L.lagMin + ((k + 0.5) / lags.length) * span - 0.5;
    return sum + (lag - q) ** 2;
  }, 0);
}

// One valid layout. Only the matching of returns to sources is ranked (by lag); where old and
// new fall is never chosen by anything but the rules, because picking the best of several position
// layouts gives the index a tell that a bot knowing the generator can use.
function pickStructure(rng, L) {
  for (let k = 0; k < 6; k++) {
    const s = tryStructure(rng, L);
    if (s) return s;
  }
  return null;
}

// True when, from every position >= from to the end, New is at least as common among the answers
// still to come as Seen and as Lookalike. Counting what is left (the level's totals are fixed) then
// never favours Seen or Lookalike late in the level, so the tally carries no answer information.
function newLeads(answers, from) {
  const left = { new: 0, seen: 0, lookalike: 0 };
  for (let i = answers.length - 1; i >= from; i--) {
    left[answers[i]] += 1;
    if (left.seen > left.new || left.lookalike > left.new) return false;
  }
  return true;
}

// Chooses which returns are lures (and their bins) so no answer repeats more than 4 times.
function assignTypes(rng, s, L) {
  const n = L.trialCount;
  const olds = [];
  for (let i = 1; i <= n; i++) if (s.kind[i] === 'old') olds.push(i);
  for (let attempt = 0; attempt < 40; attempt++) {
    // The first three pairs of returns hold one Seen and one Lookalike each, whichever way round:
    // the opening cells of a level can only hold returns, so a lopsided mix there would be a clue.
    const lures = [];
    const rest = [];
    olds.forEach((idx, k) => {
      if (k < BALANCED_PAIRS * 2) {
        if (k % 2 === 0) lures.push(rng.chance(0.5) ? idx : olds[k + 1]);
      } else rest.push(idx);
    });
    for (const idx of rng.shuffle(rest).slice(0, L.lureCount - lures.length)) lures.push(idx);
    const isLure = new Set(lures);
    const answers = [null];
    for (let i = 1; i <= n; i++) {
      if (s.kind[i] !== 'old') answers.push('new');
      else answers.push(isLure.has(i) ? 'lookalike' : 'seen');
    }
    if (longestRun(answers, L.lagMin + 1) > MAX_RUN) continue;
    if (!newLeads(answers, L.lagMin + 2)) continue;
    const bins = new Map();
    rng.shuffle(lures).forEach((i, k) => {
      bins.set(i, k < L.closeLureCount ? L.lureBinMin : L.lureBinMax);
    });
    return { isLure, bins };
  }
  return null;
}

// Families: the opening uses distinct families from the level's pool; later new creatures take a
// family seen within the last lag_max + 1 items (as every repeat and lure has), except for at most
// one deliberate introduction of a further pool family.
function assignFamilies(rng, s, L) {
  const n = L.trialCount;
  const pool = rng.shuffle([0, 1, 2, 3, 4, 5, 6, 7]).slice(0, L.familyCount);
  const fam = new Array(n + 1).fill(null);
  const used = new Map(pool.map((f) => [f, 0]));
  const openingFamilies = Math.min(L.lagMin, pool.length);
  let introAt = null;
  if (pool.length > openingFamilies && rng.chance(FAMILY_INTRO_CHANCE)) {
    const candidates = [];
    for (let i = L.lagMin + 1; i <= Math.ceil(n * 0.6); i++) {
      if (s.kind[i] === 'source') candidates.push(i);
    }
    if (candidates.length) introAt = rng.pick(candidates);
  }
  for (let i = 1; i <= n; i++) {
    let f;
    if (s.kind[i] === 'old') f = fam[s.ref[i]];
    else if (i <= L.lagMin) f = pool[(i - 1) % pool.length];
    else {
      const unused = pool.filter((p) => used.get(p) === 0);
      if (i === introAt && unused.length) f = rng.pick(unused);
      else {
        const recent = new Set();
        for (let j = Math.max(1, i - L.lagMax - 1); j < i; j++) recent.add(fam[j]);
        const options = pool.filter((p) => recent.has(p));
        const weights = options.map((p) => 1 / (1 + used.get(p)) ** 2);
        let r = rng.next() * weights.reduce((a, b) => a + b, 0);
        f = options[options.length - 1];
        for (let k = 0; k < options.length; k++) {
          r -= weights[k];
          if (r <= 0) {
            f = options[k];
            break;
          }
        }
      }
    }
    fam[i] = f;
    used.set(f, used.get(f) + 1);
  }
  return fam;
}

// --------------------------------------------------------------------------- creatures

function makePools(vectors) {
  const pools = Array.from({ length: 8 }, () => []);
  for (const v of vectors) pools[v[0]].push(v);
  return pools;
}

// True when v is at least NEW_MIN from every vector in the pools (same family checked first).
function farFromAll(v, pools) {
  const own = pools[v[0]];
  for (let k = 0; k < own.length; k++) if (vectorDistance100(v, own[k]) < NEW_MIN_100) return false;
  for (let f = 0; f < 8; f++) {
    if (f === v[0]) continue;
    const list = pools[f];
    for (let k = 0; k < list.length; k++) {
      if (vectorDistance100(v, list[k]) < NEW_MIN_100) return false;
    }
  }
  return true;
}

const NEW_TRIES = 600;
const LURE_TRIES = 40;

function newCreature(rng, family, pools) {
  for (let t = 0; t < NEW_TRIES; t++) {
    const v = toVector(randomCreature(rng, { families: [family] }));
    if (farFromAll(v, pools)) return v;
  }
  return null;
}

// A lure of `source` that is far from everything in the pools (the source is not in them yet).
function lureFor(rng, source, bin, pools) {
  const creature = fromVector(source);
  for (let t = 0; t < LURE_TRIES; t++) {
    const v = toVector(makeLure(rng, creature, bin));
    if (farFromAll(v, pools)) return v;
  }
  return null;
}

function generateCreatures(rng, s, types, fam, L, historyVectors) {
  const n = L.trialCount;
  const pools = makePools(historyVectors);
  const vecs = new Array(n + 1).fill(null);
  const lures = new Map();
  const luredSource = new Map();
  for (let i = 1; i <= n; i++) {
    if (s.kind[i] === 'old' && types.isLure.has(i)) luredSource.set(s.ref[i], types.bins.get(i));
  }
  for (let i = 1; i <= n; i++) {
    if (s.kind[i] === 'old') {
      vecs[i] = types.isLure.has(i) ? lures.get(s.ref[i]) : vecs[s.ref[i]];
      continue;
    }
    let placed = false;
    for (let t = 0; t < 30 && !placed; t++) {
      const v = newCreature(rng, fam[i], pools);
      if (!v) return null;
      if (luredSource.has(i)) {
        // Reserve the lure now, so every creature drawn before it appears stays far from it.
        const lure = lureFor(rng, v, luredSource.get(i), pools);
        if (!lure) continue;
        lures.set(i, lure);
        pools[lure[0]].push(lure);
      }
      pools[v[0]].push(v);
      vecs[i] = v;
      placed = true;
    }
    if (!placed) return null;
  }
  return vecs;
}

// ---------------------------------------------------------------------------- the level

function toItems(levelNumber, L, s, types, vecs) {
  const items = [];
  for (let i = 1; i <= L.trialCount; i++) {
    const old = s.kind[i] === 'old';
    const type = old ? (types.isLure.has(i) ? 'lure' : 'repeat') : 'new';
    const creature = fromVector(vecs[i]);
    const code = encode(creature);
    items.push({
      index: i,
      type,
      role: old ? null : s.kind[i],
      creature,
      code,
      ref: old ? s.ref[i] : null,
      bin: type === 'lure' ? types.bins.get(i) : null,
      lag: old ? i - s.ref[i] - 1 : null,
      eligible: i > L.lagMin,
      expected: EXPECTED[type],
      key: `L${levelNumber}:${i}:${code}`,
    });
  }
  return items;
}

/**
 * Builds one level's stream. `level` is a parsed settings row (settings.js); `history` is the
 * codes of every earlier creature in the run. Deterministic in (runSeed, level, history).
 * -> { levelNumber, items, seed }
 */
export function buildLevel({ runSeed, level, history = [] }) {
  const seed = levelSeed(runSeed, level.levelNumber);
  const rng = createRng(seed);
  const historyVectors = history.map(codeToVector);
  for (let attempt = 0; attempt < 400; attempt++) {
    const s = pickStructure(rng, level);
    if (!s) continue;
    const types = assignTypes(rng, s, level);
    if (!types) continue;
    const fam = assignFamilies(rng, s, level);
    const vecs = generateCreatures(rng, s, types, fam, level, historyVectors);
    if (!vecs) continue;
    const items = toItems(level.levelNumber, level, s, types, vecs);
    try {
      label(items, history);
    } catch {
      continue;
    }
    return { levelNumber: level.levelNumber, items, seed };
  }
  throw new Error(`Could not build Lookalikes level ${level.levelNumber}`);
}

/**
 * Recomputes every expected answer from the creatures alone, using only distance:
 *   seen      - the only earlier creature within NEW_MIN is an identical one in this level
 *   lookalike - the only earlier creature within NEW_MIN is within LURE_MAX, in this level
 *   new       - nothing within NEW_MIN appeared earlier in the run
 * Anything else (two near creatures, one between LURE_MAX and NEW_MIN, a near creature from an
 * earlier level) throws, as does any disagreement with the items' expected, ref or bin.
 * -> expected answers, in item order
 */
export function label(items, history = []) {
  const prior = history.map(codeToVector);
  const earlier = [];
  const out = [];
  for (const item of items) {
    if (item.creature && encode(item.creature) !== item.code) {
      throw new Error(`Item ${item.index}: creature and code disagree`);
    }
    const v = codeToVector(item.code);
    const near = [];
    for (const u of prior) {
      const d = vectorDistance100(v, u);
      if (d < NEW_MIN_100) near.push({ index: null, d });
    }
    for (const [index, u] of earlier) {
      const d = vectorDistance100(v, u);
      if (d < NEW_MIN_100) near.push({ index, d });
    }
    let expected;
    let ref = null;
    if (near.length === 0) expected = 'new';
    else if (near.length === 1 && near[0].index !== null && near[0].d === 0) {
      expected = 'seen';
      ref = near[0].index;
    } else if (near.length === 1 && near[0].index !== null && near[0].d <= LURE_MAX_100) {
      expected = 'lookalike';
      ref = near[0].index;
    } else {
      throw new Error(`Item ${item.index}: ambiguous (${near.length} near creatures)`);
    }
    if (item.expected !== undefined && item.expected !== expected) {
      throw new Error(`Item ${item.index}: expected ${item.expected}, creatures say ${expected}`);
    }
    if (item.type !== undefined && EXPECTED[item.type] !== expected) {
      throw new Error(`Item ${item.index}: type ${item.type} but creatures say ${expected}`);
    }
    if (expected !== 'new' && item.ref !== undefined && item.ref !== ref) {
      throw new Error(`Item ${item.index}: ref ${item.ref}, creatures say ${ref}`);
    }
    if (expected === 'lookalike' && item.bin != null && !inBin(near[0].d / 100, item.bin)) {
      throw new Error(`Item ${item.index}: distance ${near[0].d / 100} is outside bin ${item.bin}`);
    }
    earlier.push([item.index, v]);
    out.push(expected);
  }
  return out;
}

/**
 * The stream rules measured on one level (for tests and the harness).
 * -> { thirds: [share new in each third, after the opening], maxRun, foilPositions,
 *      sourcePositions (0..1), family: { newHits, newCount, oldHits, oldCount } }
 * family: items after the opening that have a same-family creature among the previous
 * lag_max + 1 items, split by new (eligible) and old.
 */
export function streamChecks(items, level) {
  const n = items.length;
  const isNew = (i) => items[i - 1].type === 'new';
  const thirds = newSharesByThird(isNew, n, level.lagMin);
  const answers = [null, ...items.map((it) => it.expected)];
  const maxRun = longestRun(answers, level.lagMin + 1);
  const pos = (it) => (it.index - 1) / (n - 1);
  const foilPositions = items.filter((it) => it.role === 'foil').map(pos);
  const sourcePositions = items.filter((it) => it.role === 'source').map(pos);
  const family = { newHits: 0, newCount: 0, oldHits: 0, oldCount: 0 };
  for (const it of items) {
    if (it.index <= level.lagMin) continue;
    let hit = false;
    for (let j = Math.max(1, it.index - level.lagMax - 1); j < it.index; j++) {
      if (items[j - 1].creature.family === it.creature.family) hit = true;
    }
    if (it.type === 'new') {
      family.newCount += 1;
      family.newHits += hit ? 1 : 0;
    } else {
      family.oldCount += 1;
      family.oldHits += hit ? 1 : 0;
    }
  }
  return { thirds, maxRun, foilPositions, sourcePositions, family };
}

/** The earlier item in `items` closest to items[index - 1] (for the review card), or null. */
export function closestEarlier(items, index) {
  const current = items[index - 1];
  if (!current) return null;
  const v = codeToVector(current.code);
  let best = null;
  let bestD = Infinity;
  for (let j = 0; j < index - 1; j++) {
    const d = vectorDistance100(v, codeToVector(items[j].code));
    if (d < bestD) {
      bestD = d;
      best = items[j];
    }
  }
  return best;
}

// ------------------------------------------------------------------------------ practice

const PRACTICE_MEMORY = 64;

/**
 * An endless, untimed practice stream. next(targetBin) returns the next StreamItem; a lure
 * returned now uses targetBin (1-5), so the caller can adapt the difficulty. Only the last 64
 * creatures are remembered (distance rules apply against them), so memory stays flat.
 */
export function createPracticeStream(seed, { lagMin = 2, lagMax = 6, families = [0, 1, 2, 3] }) {
  const rng = createRng(seed >>> 0);
  const fams = families.length ? [...families] : [0];
  let index = 0;
  const memory = []; // { index, vec, family, expected }
  const schedule = new Map(); // index -> { ref, type }

  const pools = () => makePools(memory.map((m) => m.vec));
  const remember = (entry) => {
    memory.push(entry);
    if (memory.length > PRACTICE_MEMORY) memory.shift();
  };
  const find = (i) => memory.find((m) => m.index === i);
  const recentRun = () => {
    const last = memory.slice(-MAX_RUN).map((m) => m.expected);
    return last.length === MAX_RUN && last.every((e) => e === last[0]) ? last[0] : null;
  };

  function pickFamily(i) {
    if (i <= lagMin) return fams[(i - 1) % fams.length];
    const recent = new Set(memory.filter((m) => m.index >= i - lagMax - 1).map((m) => m.family));
    const options = fams.filter((f) => recent.has(f));
    if (!options.length || rng.chance(0.08)) return rng.pick(fams);
    return rng.pick(options);
  }

  function emitOld(i, { ref, type }, targetBin) {
    const source = find(ref);
    let vec = source.vec;
    let actualType = type;
    let bin = null;
    if (type === 'lure') {
      bin = Math.min(5, Math.max(1, Math.round(targetBin || 3)));
      const others = makePools(memory.filter((m) => m.index !== ref).map((m) => m.vec));
      const lure = lureFor(rng, source.vec, bin, others);
      if (lure) vec = lure;
      else {
        actualType = 'repeat';
        bin = null;
      }
    }
    return { type: actualType, role: null, vec, ref, bin };
  }

  function next(targetBin = 3) {
    index += 1;
    const i = index;
    let due = schedule.get(i);
    const run = recentRun();
    if (!due && run === 'new' && i > lagMin) {
      // Break a run of New answers by bringing a pending return forward (lag stays >= lagMin).
      for (const [t, entry] of schedule) {
        if (t > i && i - entry.ref - 1 >= lagMin) {
          schedule.delete(t);
          due = entry;
          break;
        }
      }
    } else if (due) schedule.delete(i);
    let made;
    if (due) made = emitOld(i, due, targetBin);
    else {
      const family = pickFamily(i);
      let vec = newCreature(rng, family, pools());
      if (!vec) {
        // Too crowded in this family: fall back to any allowed family.
        for (const f of rng.shuffle(fams)) {
          vec = newCreature(rng, f, pools());
          if (vec) break;
        }
      }
      if (!vec) throw new Error('Practice stream could not draw a new creature');
      const free = [];
      for (let l = lagMin; l <= lagMax; l++) if (!schedule.has(i + l + 1)) free.push(l);
      const asSource = free.length > 0 && rng.chance(0.7);
      if (asSource) {
        const lag = rng.pick(free);
        schedule.set(i + lag + 1, { ref: i, type: rng.chance(0.5) ? 'lure' : 'repeat' });
      }
      made = { type: 'new', role: asSource ? 'source' : 'foil', vec, ref: null, bin: null };
    }
    const creature = fromVector(made.vec);
    const code = encode(creature);
    const item = {
      index: i,
      type: made.type,
      role: made.role,
      creature,
      code,
      ref: made.ref,
      bin: made.bin,
      lag: made.ref === null ? null : i - made.ref - 1,
      eligible: i > lagMin,
      expected: EXPECTED[made.type],
      key: `P:${i}:${code}`,
    };
    remember({ index: i, vec: made.vec, family: creature.family, expected: item.expected });
    return item;
  }

  return { next };
}

// --------------------------------------------------------------------------- seed templates

/**
 * The 10 level streams at a fixed run seed, as plain rows for seed.sql's stream templates:
 * [{ level_number, trial_number, trial_type, ref_trial, similarity, stimulus }].
 */
export function seedTemplates(runSeed = SEED_RUN, levels = LEVELS) {
  const history = [];
  const rows = [];
  for (const level of levels) {
    const { items } = buildLevel({ runSeed, level, history });
    for (const it of items) {
      rows.push({
        level_number: level.levelNumber,
        trial_number: it.index,
        trial_type: it.type,
        ref_trial: it.ref,
        similarity: it.bin,
        stimulus: it.code,
      });
    }
    for (const it of items) history.push(it.code);
  }
  return rows;
}

/**
 * The template rows as SQL tuples, one per line, for pasting between the
 * "-- BEGIN Lookalikes stream templates" / "-- END" markers after a
 * (level_number, trial_number, trial_type, ref_trial, similarity, stimulus) VALUES list.
 * The last line ends with ';'.
 */
export function seedTemplateSql(rows = seedTemplates()) {
  const sql = (v) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v}'`);
  return rows
    .map((r, k) => {
      const values = [
        r.level_number,
        r.trial_number,
        r.trial_type,
        r.ref_trial,
        r.similarity,
        r.stimulus,
      ];
      return `(${values.map(sql).join(', ')})${k === rows.length - 1 ? ';' : ','}`;
    })
    .join('\n');
}
