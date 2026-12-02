/**
 * Lookalikes creatures: the data model, the distance between two creatures, the stored code
 * and the plain-language descriptions. Pure data and functions; the drawing is creatureArt.js.
 *
 * Creature = { family: 0..7, parts: { body: [t, v], back: [t, v], pattern: [t, v], tail: [t, v],
 *   limbs: [t, v], antennae: [t, v], eyes: [t, v], mouth: [t, v] } }
 * t = type index into PART_TYPES[part], v = variant 0 | 1.
 */

export const INK = '#2b2d42';

// Each family has a fixed colour, so colour never carries answer information (a lookalike always
// keeps its source's family). `posture` picks the body plan and anchor points in creatureArt.js.
export const FAMILIES = [
  { id: 0, name: 'Puffling', colour: '#f4a261', ink: INK, posture: 'puff' },
  { id: 1, name: 'Longtail', colour: '#2a9d8f', ink: INK, posture: 'long' },
  { id: 2, name: 'Stiltling', colour: '#e9c46a', ink: INK, posture: 'stilt' },
  { id: 3, name: 'Shellback', colour: '#8ab17d', ink: INK, posture: 'shell' },
  { id: 4, name: 'Fuzzlet', colour: '#c77dff', ink: INK, posture: 'fuzz' },
  { id: 5, name: 'Snoutkin', colour: '#6fa8dc', ink: INK, posture: 'snout' },
  { id: 6, name: 'Wobbler', colour: '#f28482', ink: INK, posture: 'wobble' },
  { id: 7, name: 'Fernback', colour: '#b5838d', ink: INK, posture: 'fern' },
];

export const PARTS = ['body', 'back', 'pattern', 'tail', 'limbs', 'antennae', 'eyes', 'mouth'];

// What a part is called in a sentence ("the tail changed from curled to forked").
export const PART_LABELS = {
  body: 'body',
  back: 'back',
  pattern: 'pattern',
  tail: 'tail',
  limbs: 'legs',
  antennae: 'antennae',
  eyes: 'eyes',
  mouth: 'mouth',
};

// id: stable key; name: the type as a noun phrase; short: the type alone, for "changed from A to
// B"; variants: what the variant switches between; phrases: the full description per variant.
// Every variant changes a silhouette or a count, so it is visible at 160 px.
function type(id, name, short, variants, phrases) {
  return { id, name, short, variants, phrases };
}

export const PART_TYPES = {
  body: [
    type(
      'round',
      'round body',
      'round',
      ['a smooth edge', 'a scalloped edge'],
      ['round body with a smooth edge', 'round body with a scalloped edge']
    ),
    type(
      'oval',
      'oval body',
      'oval',
      ['a smooth edge', 'a scalloped edge'],
      ['oval body with a smooth edge', 'oval body with a scalloped edge']
    ),
    type(
      'pear',
      'pear-shaped body',
      'pear-shaped',
      ['a smooth edge', 'a scalloped edge'],
      ['pear-shaped body with a smooth edge', 'pear-shaped body with a scalloped edge']
    ),
    type(
      'bean',
      'bean-shaped body',
      'bean-shaped',
      ['a smooth edge', 'a scalloped edge'],
      ['bean-shaped body with a smooth edge', 'bean-shaped body with a scalloped edge']
    ),
  ],
  back: [
    type(
      'spines',
      'back spines',
      'spines',
      ['three', 'four'],
      ['three back spines', 'four back spines']
    ),
    type('fin', 'back fin', 'a fin', ['short', 'tall'], ['a short back fin', 'a tall back fin']),
    type(
      'plates',
      'back plates',
      'plates',
      ['three', 'four'],
      ['three back plates', 'four back plates']
    ),
    type('tufts', 'back tufts', 'tufts', ['two', 'three'], ['two back tufts', 'three back tufts']),
    type('sail', 'back sail', 'a sail', ['low', 'high'], ['a low back sail', 'a high back sail']),
  ],
  pattern: [
    type('spots', 'spots', 'spots', ['sparse', 'dense'], ['sparse spots', 'dense spots']),
    type('stripes', 'stripes', 'stripes', ['two', 'four'], ['two stripes', 'four stripes']),
    type('rings', 'rings', 'rings', ['two', 'four'], ['two rings', 'four rings']),
    type(
      'zigzag',
      'zigzag bands',
      'zigzags',
      ['one', 'two'],
      ['one zigzag band', 'two zigzag bands']
    ),
    type('patches', 'patches', 'patches', ['two', 'four'], ['two patches', 'four patches']),
    type(
      'freckles',
      'freckles',
      'freckles',
      ['sparse', 'dense'],
      ['sparse freckles', 'dense freckles']
    ),
  ],
  tail: [
    type(
      'curl',
      'curled tail',
      'curled',
      ['turning up', 'turning down'],
      ['curled tail turning up', 'curled tail turning down']
    ),
    type(
      'fluffy',
      'fluffy tail',
      'fluffy',
      ['one puff', 'two puffs'],
      ['fluffy tail with one puff', 'fluffy tail with two puffs']
    ),
    type(
      'spade',
      'spade tail',
      'spade-tipped',
      ['a round tip', 'a pointed tip'],
      ['spade tail with a round tip', 'spade tail with a pointed tip']
    ),
    type(
      'stub',
      'stubby tail',
      'stubby',
      ['pointing up', 'pointing down'],
      ['stubby tail pointing up', 'stubby tail pointing down']
    ),
    type(
      'fork',
      'forked tail',
      'forked',
      ['two prongs', 'three prongs'],
      ['forked tail with two prongs', 'forked tail with three prongs']
    ),
    type(
      'ribbon',
      'ribbon tail',
      'ribbon-like',
      ['one wave', 'two waves'],
      ['ribbon tail with one wave', 'ribbon tail with two waves']
    ),
  ],
  limbs: [
    type(
      'stubby',
      'stubby legs',
      'stubby legs',
      ['two pairs', 'three pairs'],
      ['two pairs of stubby legs', 'three pairs of stubby legs']
    ),
    type(
      'long',
      'long legs',
      'long legs',
      ['two pairs', 'three pairs'],
      ['two pairs of long legs', 'three pairs of long legs']
    ),
    type(
      'flippers',
      'flippers',
      'flippers',
      ['two pairs', 'three pairs'],
      ['two pairs of flippers', 'three pairs of flippers']
    ),
    type(
      'tentacles',
      'tentacles',
      'tentacles',
      ['two pairs', 'three pairs'],
      ['two pairs of tentacles', 'three pairs of tentacles']
    ),
    type(
      'stilts',
      'stilt legs',
      'stilts',
      ['two pairs', 'three pairs'],
      ['two pairs of stilt legs', 'three pairs of stilt legs']
    ),
  ],
  antennae: [
    type(
      'bobble',
      'bobble antennae',
      'bobbles',
      ['one', 'two'],
      ['one bobble antenna', 'two bobble antennae']
    ),
    type(
      'curly',
      'curly antennae',
      'curls',
      ['one', 'two'],
      ['one curly antenna', 'two curly antennae']
    ),
    type(
      'fern',
      'leafy antennae',
      'leaves',
      ['one', 'two'],
      ['one leafy antenna', 'two leafy antennae']
    ),
    type('horn', 'horns', 'horns', ['one', 'two'], ['one horn', 'two horns']),
    type('feeler', 'feelers', 'feelers', ['one', 'two'], ['one long feeler', 'two long feelers']),
    type(
      'star',
      'star antennae',
      'stars',
      ['one', 'two'],
      ['one star-tipped antenna', 'two star-tipped antennae']
    ),
  ],
  eyes: [
    type('round', 'round eyes', 'round', ['two', 'three'], ['two round eyes', 'three round eyes']),
    type(
      'sleepy',
      'sleepy eyes',
      'sleepy',
      ['two', 'three'],
      ['two sleepy eyes', 'three sleepy eyes']
    ),
    type(
      'starry',
      'starry eyes',
      'starry',
      ['two', 'three'],
      ['two starry eyes', 'three starry eyes']
    ),
    type('slit', 'slit eyes', 'slit', ['two', 'three'], ['two slit eyes', 'three slit eyes']),
    type(
      'stalk',
      'stalk eyes',
      'on stalks',
      ['two', 'three'],
      ['two eyes on stalks', 'three eyes on stalks']
    ),
  ],
  mouth: [
    type('smile', 'smile', 'a smile', ['open', 'closed'], ['open smile', 'closed smile']),
    type('beak', 'beak', 'a beak', ['open', 'closed'], ['open beak', 'closed beak']),
    type(
      'fangs',
      'fangs',
      'fangs',
      ['open', 'closed'],
      ['two fangs in an open mouth', 'two fangs over a closed mouth']
    ),
    type(
      'tube',
      'tube mouth',
      'a tube',
      ['open', 'closed'],
      ['open tube mouth', 'closed tube mouth']
    ),
    type(
      'o',
      'O-shaped mouth',
      'an O',
      ['open', 'closed'],
      ['wide-open O mouth', 'small pursed O mouth']
    ),
  ],
};

export const WEIGHTS = {
  body: 1.2,
  back: 1.2,
  pattern: 1.1,
  tail: 1.0,
  limbs: 1.0,
  antennae: 0.9,
  eyes: 0.8,
  mouth: 0.7,
};

// Distances are summed in hundredths so that band edges (2.9, 3.4, 4.5 ...) compare exactly.
const FAMILY_100 = 300;
const TYPE_100 = PARTS.map((p) => Math.round(WEIGHTS[p] * 100));
const VARIANT_100 = PARTS.map((p) => Math.round(WEIGHTS[p] * 40));
const TYPE_COUNTS = PARTS.map((p) => PART_TYPES[p].length);

/** Creature -> flat array [family, t0, v0, ..., t7, v7] (PARTS order). */
export function toVector(c) {
  const v = new Array(17);
  v[0] = c.family;
  for (let i = 0; i < PARTS.length; i++) {
    const [t, variant] = c.parts[PARTS[i]];
    v[1 + 2 * i] = t;
    v[2 + 2 * i] = variant;
  }
  return v;
}

/** Distance in hundredths between two vectors from toVector (an integer). */
export function vectorDistance100(a, b) {
  let d = a[0] === b[0] ? 0 : FAMILY_100;
  for (let i = 0; i < 8; i++) {
    const k = 1 + 2 * i;
    if (a[k] !== b[k]) d += TYPE_100[i];
    else if (a[k + 1] !== b[k + 1]) d += VARIANT_100[i];
  }
  return d;
}

/**
 * 3.0 * [family differs] + sum over parts of weight * (1 if the type differs, 0.4 if only the
 * variant differs, else 0).
 */
export function distance(a, b) {
  return vectorDistance100(toVector(a), toVector(b)) / 100;
}

/** '1-' + 17 digits: family, then type and variant per part in PARTS order. */
export function encode(c) {
  return `1-${toVector(c).join('')}`;
}

const CODE = /^1-(\d{17})$/;

/** Inverse of encode. Throws on anything that is not a valid creature code. */
export function decode(code) {
  const match = typeof code === 'string' ? CODE.exec(code) : null;
  if (!match) throw new Error(`Not a creature code: ${code}`);
  const digits = match[1].split('').map(Number);
  if (digits[0] >= FAMILIES.length) throw new Error(`Unknown family in ${code}`);
  const parts = {};
  PARTS.forEach((part, i) => {
    const t = digits[1 + 2 * i];
    const v = digits[2 + 2 * i];
    if (t >= TYPE_COUNTS[i] || v > 1) throw new Error(`Bad ${part} in ${code}`);
    parts[part] = [t, v];
  });
  return { family: digits[0], parts };
}

/** Code -> vector without building the creature object (fast path for the stream builder). */
export function codeToVector(code) {
  return toVector(decode(code));
}

export function partPhrase(part, [t, v]) {
  return PART_TYPES[part][t].phrases[v];
}

/**
 * The full sentence a screen reader hears, e.g. "Puffling: round body with a scalloped edge,
 * four back spines, dense spots, curled tail turning up, ...".
 */
export function describe(c) {
  const phrases = PARTS.map((part) => partPhrase(part, c.parts[part]));
  return `${FAMILIES[c.family].name}: ${phrases.join(', ')}.`;
}

/**
 * The parts that differ between two creatures, in PARTS order. A type change names the types
 * ('curled tail' -> 'forked tail'); a variant-only change names the full phrases
 * ('curled tail turning up' -> 'curled tail turning down').
 */
export function diffParts(a, b) {
  const out = [];
  for (const part of PARTS) {
    const [ta, va] = a.parts[part];
    const [tb, vb] = b.parts[part];
    if (ta !== tb) {
      out.push({
        part,
        from: PART_TYPES[part][ta].name,
        to: PART_TYPES[part][tb].name,
        kind: 'type',
      });
    } else if (va !== vb) {
      out.push({
        part,
        from: partPhrase(part, [ta, va]),
        to: partPhrase(part, [tb, vb]),
        kind: 'variant',
      });
    }
  }
  return out;
}

function joinClauses(clauses) {
  if (clauses.length <= 1) return clauses.join('');
  return `${clauses.slice(0, -1).join(', ')} and ${clauses[clauses.length - 1]}`;
}

/**
 * One plain clause per changed part: "the tail changed from curled to forked",
 * "the back spines changed from three to four". `earlier` is the creature seen first.
 */
export function changeClauses(earlier, later) {
  const clauses = [];
  for (const part of PARTS) {
    const [ta, va] = earlier.parts[part];
    const [tb, vb] = later.parts[part];
    if (ta !== tb) {
      const from = PART_TYPES[part][ta].short;
      const to = PART_TYPES[part][tb].short;
      clauses.push(`the ${PART_LABELS[part]} changed from ${from} to ${to}`);
    } else if (va !== vb) {
      const t = PART_TYPES[part][ta];
      clauses.push(`the ${t.name} changed from ${t.variants[va]} to ${t.variants[vb]}`);
    }
  }
  return clauses;
}

/**
 * The review card's one sentence of why. `item` is the current stream item, `earlier` the
 * creature it should be compared with (its source, or the closest earlier creature for a new one).
 */
export function explainAnswer(item, earlier) {
  if (item.expected === 'seen') {
    return "It's an exact repeat: every part matches the one you saw earlier.";
  }
  if (item.expected === 'lookalike') {
    const clauses = changeClauses(earlier, item.creature);
    return `It's a lookalike: ${joinClauses(clauses)}.`;
  }
  return "It's new: no creature like it appeared before, so the answer was New.";
}

/** A uniformly random creature from one of the allowed families. */
export function randomCreature(rng, { families }) {
  const family = families[rng.int(0, families.length - 1)];
  const parts = {};
  PARTS.forEach((part, i) => {
    parts[part] = [rng.int(0, TYPE_COUNTS[i] - 1), rng.int(0, 1)];
  });
  return { family, parts };
}

/** Vector -> creature object. */
export function fromVector(v) {
  const parts = {};
  PARTS.forEach((part, i) => {
    parts[part] = [v[1 + 2 * i], v[2 + 2 * i]];
  });
  return { family: v[0], parts };
}
