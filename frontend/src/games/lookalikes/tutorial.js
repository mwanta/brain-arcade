/**
 * The Lookalikes tutorial script: one concept per lesson, learn by doing.
 *
 *   New        1 (taught), 2 (your turn)
 *   Seen       3 (taught, the original beside it), 4 (a mixing-in item), 5 (your turn)
 *   Lookalike  6 (a mixing-in item), 7 (taught, the changed part ringed beside the original),
 *              8 (your turn)
 *
 * buildTutorial() -> { steps, items, outro }
 *   steps[i] = { item, coach, hint, right, wrong, concept, kind, spotlight, reference,
 *                compare, changed }
 *     concept    'new' | 'seen' | 'lookalike': the lesson the step belongs to
 *     kind       'teach' (spotlight on the answer, original beside it) | 'try' | 'mix'
 *     spotlight  the answer to point at, or null
 *     reference  1-based step whose creature is shown beside this one, or null
 *     compare    'same' | 'changed' (what the pair shows), or null
 *     changed    ids of the changed parts (for the rings), [] when none
 *   outro    = { title, recap, points } for the closing card
 * Everything is fixed by TUTORIAL_SEED, so the tutorial is the same on every visit.
 */
import { createRng } from '../drift/random.js';
import {
  FAMILIES,
  diffParts,
  encode,
  fromVector,
  randomCreature,
  toVector,
  vectorDistance100,
} from './creatures.js';
import { NEW_MIN, makeLure } from './lures.js';
import { EXPECTED } from './scoring.js';

export const TUTORIAL_SEED = 20261202;
const NEW_MIN_100 = Math.round(NEW_MIN * 100);

const PART_WORDS = {
  body: 'body',
  back: 'back',
  pattern: 'pattern',
  tail: 'tail',
  limbs: 'legs',
  antennae: 'antennae',
  eyes: 'eyes',
  mouth: 'mouth',
};

/** "tail", "tail and eyes", "tail, eyes and mouth". */
export function listParts(parts) {
  const words = parts.map((p) => PART_WORDS[p] ?? p);
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}

// Script: kind of creature, what it refers to (1-based earlier step), the lure's closeness bin,
// family choice for new creatures, and the lesson fields. `coach` may be a function of the
// changed parts.
const SCRIPT = [
  {
    kind: 'new',
    concept: 'new',
    mode: 'teach',
    spotlight: 'new',
    coach: 'A creature you have never seen. Press New.',
    right: 'Logged. It joins your field guide.',
    wrong: 'You have not seen this one yet, so it is New.',
  },
  {
    kind: 'new',
    concept: 'new',
    mode: 'try',
    coach: 'Your turn. Seen it before?',
    right: 'Yes, brand new. Logged.',
    wrong: 'It looks nothing like the first one, so it is New.',
  },
  {
    kind: 'repeat',
    of: 1,
    concept: 'seen',
    mode: 'teach',
    spotlight: 'seen',
    reference: 1,
    compare: 'same',
    coach: 'The very same creature, part for part. Press Seen.',
    right: 'Yes. An exact repeat is Seen.',
    wrong: 'It matches the first creature exactly. An exact repeat is Seen.',
  },
  {
    kind: 'new',
    concept: 'seen',
    mode: 'mix',
    coach: 'Next one. Have you seen it?',
    right: 'Right, it is new.',
    wrong: 'Nothing matches it, so it is New.',
  },
  {
    kind: 'repeat',
    of: 2,
    concept: 'seen',
    mode: 'try',
    coach: 'Your turn. Seen it, or new?',
    right: 'Yes. You remembered it. Seen.',
    wrong: 'It is exactly the second creature you met. That is Seen.',
  },
  {
    kind: 'new',
    sameFamilyAs: 4,
    concept: 'lookalike',
    mode: 'mix',
    coach: 'Next one. What is it?',
    right: 'Same colour, new creature. New.',
    wrong: 'Same colour as an earlier one, but a different creature. New.',
  },
  {
    kind: 'lure',
    of: 4,
    bin: 3,
    concept: 'lookalike',
    mode: 'teach',
    spotlight: 'lookalike',
    reference: 4,
    compare: 'changed',
    coach: (changed) => `Almost the same, but the ${listParts(changed)} changed. Press Lookalike.`,
    right: 'Yes. A near-twin is a Lookalike.',
    wrong: 'A part changed, so it is not an exact repeat. A Lookalike.',
  },
  {
    kind: 'lure',
    of: 6,
    bin: 4,
    concept: 'lookalike',
    mode: 'try',
    coach: 'Your turn. New, Lookalike or Seen?',
    right: 'Yes. Close, but not the same.',
    wrong: 'It is close to the creature before it, but parts changed. A Lookalike.',
  },
];

export const OUTRO = {
  title: 'You are ready',
  recap: [
    { response: 'new', label: 'New', keys: ['1', 'N'], line: 'Never seen it' },
    { response: 'lookalike', label: 'Lookalike', keys: ['2', 'L'], line: 'A part changed' },
    { response: 'seen', label: 'Seen', keys: ['3', 'S'], line: 'Exactly the same' },
  ],
  points: [
    'Each level tells you how many slips are allowed before it starts.',
    'The clock starts in the real game.',
    'Lookalikes get closer as you climb.',
  ],
};

const far = (v, vectors) => vectors.every((u) => vectorDistance100(v, u) >= NEW_MIN_100);

function drawNew(rng, family, vectors) {
  for (let t = 0; t < 2000; t++) {
    const v = toVector(randomCreature(rng, { families: [family] }));
    if (far(v, vectors)) return v;
  }
  throw new Error('Tutorial: no new creature found');
}

function drawLure(rng, sourceVec, bin, others) {
  const source = fromVector(sourceVec);
  for (let t = 0; t < 200; t++) {
    const v = toVector(makeLure(rng, source, bin));
    if (far(v, others)) return v;
  }
  throw new Error('Tutorial: no lure found');
}

let cached = null;

/** The eight-step script. Deterministic; the result is cached and must be treated as read-only. */
export function buildTutorial() {
  if (cached) return cached;
  const rng = createRng(TUTORIAL_SEED);
  const vecs = []; // index = step - 1
  const steps = [];
  const pickFamilies = rng.shuffle(FAMILIES.map((f) => f.id));
  let freshFamily = 0;
  SCRIPT.forEach((spec, k) => {
    const index = k + 1;
    const refVec = spec.of ? vecs[spec.of - 1] : null;
    let vec;
    let bin = null;
    if (spec.kind === 'new') {
      const family = spec.sameFamilyAs
        ? vecs[spec.sameFamilyAs - 1][0]
        : pickFamilies[freshFamily++ % pickFamilies.length];
      vec = drawNew(rng, family, vecs);
    } else if (spec.kind === 'repeat') {
      vec = refVec;
    } else {
      bin = spec.bin;
      // Far from everything earlier except its own source (and exact repeats of it).
      const others = vecs.filter((v) => v !== refVec);
      vec = drawLure(rng, refVec, bin, others);
    }
    vecs.push(vec);
    const creature = fromVector(vec);
    const code = encode(creature);
    const item = {
      index,
      type: spec.kind,
      role: spec.kind === 'new' ? 'foil' : null,
      creature,
      code,
      ref: spec.of ?? null,
      bin,
      lag: spec.of ? index - spec.of - 1 : null,
      eligible: true,
      expected: EXPECTED[spec.kind],
      key: `T:${index}:${code}`,
    };
    const changed =
      spec.compare === 'changed'
        ? diffParts(fromVector(vecs[spec.reference - 1]), creature).map((d) => d.part)
        : [];
    steps.push({
      item,
      coach: typeof spec.coach === 'function' ? spec.coach(changed) : spec.coach,
      hint: null,
      right: spec.right,
      wrong: spec.wrong,
      concept: spec.concept,
      kind: spec.mode,
      spotlight: spec.spotlight ?? null,
      reference: spec.reference ?? null,
      compare: spec.compare ?? null,
      changed,
    });
  });
  // Sources that are returned to are not foils.
  for (const s of steps) {
    if (s.item.ref) steps[s.item.ref - 1].item.role = 'source';
  }
  cached = { steps, items: steps.map((s) => s.item), outro: OUTRO };
  return cached;
}

let cachedRetry = null;

/**
 * The second go at the lookalike lesson, offered once when the player missed it: the same source
 * creature again, then a different near-twin of it with the changed part ringed and a hint.
 * buildRetry() -> { steps, items } in the same shape as buildTutorial(); deterministic.
 */
export function buildRetry() {
  if (cachedRetry) return cachedRetry;
  const base = buildTutorial();
  const source = base.items[3]; // step 4, the source of the taught lookalike
  const sourceVec = toVector(source.creature);
  const rng = createRng(TUTORIAL_SEED + 1);
  const firstChanged = new Set(base.steps[6].changed);
  let vec = null;
  let changed = [];
  for (let t = 0; t < 80; t++) {
    const candidate = drawLure(rng, sourceVec, 3, []);
    const parts = diffParts(source.creature, fromVector(candidate)).map((d) => d.part);
    vec = candidate;
    changed = parts;
    // A near-twin that differs in another part than the first lesson did, if one turns up.
    if (
      encode(fromVector(candidate)) !== base.items[6].code &&
      parts.some((p) => !firstChanged.has(p))
    ) {
      break;
    }
  }
  const makeItem = (index, type, creature, extra) => {
    const code = encode(creature);
    return {
      index,
      type,
      role: type === 'new' ? 'source' : null,
      creature,
      code,
      ref: null,
      bin: null,
      lag: null,
      eligible: true,
      expected: EXPECTED[type],
      key: `R:${index}:${code}`,
      ...extra,
    };
  };
  const first = makeItem(1, 'new', source.creature);
  const second = makeItem(2, 'lure', fromVector(vec), { ref: 1, bin: 3, lag: 0 });
  const listed = listParts(changed);
  const steps = [
    {
      item: first,
      coach: 'One more try at lookalikes. First, take a look at this one.',
      hint: null,
      right: 'Logged. Remember it.',
      wrong: 'You have not seen this one yet, so it is New.',
      concept: 'lookalike',
      kind: 'mix',
      spotlight: null,
      reference: null,
      compare: null,
      changed: [],
    },
    {
      item: second,
      coach: 'Is this an exact repeat, or a lookalike?',
      hint: `Hint: the ${listed} changed. Compare it with the ringed part.`,
      right: 'Yes. A part changed, so it is a Lookalike.',
      wrong: `The ${listed} changed, so it is not an exact repeat. A Lookalike.`,
      concept: 'lookalike',
      kind: 'teach',
      spotlight: 'lookalike',
      reference: 1,
      compare: 'changed',
      changed,
    },
  ];
  cachedRetry = { steps, items: steps.map((s) => s.item) };
  return cachedRetry;
}

export default buildTutorial;
