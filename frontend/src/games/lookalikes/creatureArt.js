/**
 * Lookalikes creature art: Creature -> SVG shape data (pure, no DOM).
 *
 * creatureShapes(c) -> { viewBox: '0 0 200 200', shapes, boxes }
 *   shapes: [{ part, d, fill, stroke, strokeWidth }] in paint order (render each as a <path>, with
 *     stroke-linejoin and stroke-linecap 'round'). `part` is one of PARTS, or 'family' for the
 *     family's fixed features (head, snout, shell rim ...), which never change within a family.
 *   boxes: { [part]: { x, y, w, h } } for the 8 PARTS, used to ring a changed part.
 *
 * The creature faces right and stands on a ground line at y = 184. The family sets the body plan
 * (proportions, lean, head, signature feature); the parts are attached to the body's outline, so
 * every part fits every body type. Every shape has the dark ink outline.
 */
import { FAMILIES, INK, PARTS, PART_TYPES, encode } from './creatures.js';

export const VIEW_BOX = '0 0 200 200';
const GROUND = 184;
const TAU = Math.PI * 2;
const rad = (deg) => (deg * Math.PI) / 180;

// ---------------------------------------------------------------------------------- colours

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Mixes two #rrggbb colours: t = 0 gives a, t = 1 gives b. */
export function mix(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

const WHITE = '#fffdf7';
const MOUTH_DARK = '#5b2333';
const TONGUE = '#ef8a9a';
const BEAK = '#f6bd60';
const BONE = '#f1e3c8';
const LEAF = '#9cc96b';
const BOBBLE = '#ffe08a';
const STAR = '#ffd166';
const IRIS = '#f4e285';
const IRIS_DEEP = '#8fcf5a';
const BLUSH = '#f7a6a1';

function palette(family) {
  const base = FAMILIES[family].colour;
  return {
    base,
    shade: mix(base, INK, 0.32),
    deep: mix(base, INK, 0.5),
    light: mix(base, '#ffffff', 0.45),
    pale: mix(base, '#ffffff', 0.7),
  };
}

// Stroke widths in viewBox units (200 units = the creature's full size).
const SW_BODY = 3.6;
const SW = 3.8;
const SW_FINE = 2.9;

// ------------------------------------------------------------------------- path primitives
// A subpath is { cmds: [['M', x, y] | ['L', x, y] | ['C', x1, y1, x2, y2, x, y] |
// ['Q', x1, y1, x, y] | ['Z']] }. Coordinates stay numeric until the shape is formatted.

const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const scale = (a, k) => [a[0] * k, a[1] * k];
const len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l];
};
const dir = (deg) => [Math.cos(rad(deg)), Math.sin(rad(deg))];
const lerp = (a, b, t) => a + (b - a) * t;

/** Smooth curve through points (Catmull-Rom as cubic Beziers). */
function smooth(points, closed = true) {
  const n = points.length;
  const cmds = [['M', points[0][0], points[0][1]]];
  const get = (i) => {
    if (closed) return points[(i + n) % n];
    return points[Math.max(0, Math.min(n - 1, i))];
  };
  const segments = closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const p0 = get(i - 1);
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = get(i + 2);
    cmds.push([
      'C',
      p1[0] + (p2[0] - p0[0]) / 6,
      p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6,
      p2[1] - (p3[1] - p1[1]) / 6,
      p2[0],
      p2[1],
    ]);
  }
  if (closed) cmds.push(['Z']);
  return { cmds };
}

/** Straight-edged polygon. */
function poly(points) {
  const cmds = [['M', points[0][0], points[0][1]]];
  for (let i = 1; i < points.length; i++) cmds.push(['L', points[i][0], points[i][1]]);
  cmds.push(['Z']);
  return { cmds };
}

/** Circle as four cubic arcs; `reverse` winds it the other way (a hole inside a nonzero fill). */
function circle(cx, cy, r, reverse = false) {
  return ellipse(cx, cy, r, r, 0, reverse);
}

function ellipse(cx, cy, rx, ry, rotDeg = 0, reverse = false) {
  const k = 0.5523;
  const c = Math.cos(rad(rotDeg));
  const s = Math.sin(rad(rotDeg));
  const P = (x, y) => [cx + x * c - y * s, cy + x * s + y * c];
  let pts = [
    [P(rx, 0), P(rx, ry * k), P(rx * k, ry), P(0, ry)],
    [P(0, ry), P(-rx * k, ry), P(-rx, ry * k), P(-rx, 0)],
    [P(-rx, 0), P(-rx, -ry * k), P(-rx * k, -ry), P(0, -ry)],
    [P(0, -ry), P(rx * k, -ry), P(rx, -ry * k), P(rx, 0)],
  ];
  if (reverse) pts = pts.reverse().map((q) => [q[3], q[2], q[1], q[0]]);
  const cmds = [['M', ...pts[0][0]]];
  for (const q of pts) cmds.push(['C', ...q[1], ...q[2], ...q[3]]);
  cmds.push(['Z']);
  return { cmds };
}

/** Points along a polyline, resampled to `count` evenly spaced points. */
function resample(points, count) {
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + len(sub(points[i], points[i - 1])));
  const total = cum[cum.length - 1] || 1;
  const out = [];
  let j = 1;
  for (let k = 0; k < count; k++) {
    const target = (total * k) / (count - 1);
    while (j < points.length - 1 && cum[j] < target) j++;
    const t = (target - cum[j - 1]) / (cum[j] - cum[j - 1] || 1);
    out.push([lerp(points[j - 1][0], points[j][0], t), lerp(points[j - 1][1], points[j][1], t)]);
  }
  return out;
}

/**
 * A filled tube around a centre line: half-width goes from w0 to w1, with a round cap at the
 * end (and at the start when capStart). Used for tails, legs, stalks and stripes.
 */
function tube(center, w0, w1, { capStart = false, samples = 14 } = {}) {
  const pts = resample(center, samples);
  const n = pts.length;
  const left = [];
  const right = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    const t = unit(sub(b, a));
    const nrm = [-t[1], t[0]];
    const w = lerp(w0, w1, i / (n - 1));
    left.push(add(pts[i], scale(nrm, w)));
    right.push(sub(pts[i], scale(nrm, w)));
  }
  const cap = (p, t, w, steps = 4) => {
    // Half circle from the left side to the right side around the tip, bulging along t.
    const nrm = [-t[1], t[0]];
    const out = [];
    for (let s = 1; s < steps; s++) {
      const a = (Math.PI * s) / steps;
      out.push(add(p, add(scale(nrm, w * Math.cos(a)), scale(t, w * Math.sin(a)))));
    }
    return out;
  };
  const tEnd = unit(sub(pts[n - 1], pts[n - 2]));
  const tStart = unit(sub(pts[0], pts[1]));
  const outline = [
    ...left,
    ...cap(pts[n - 1], tEnd, w1),
    ...right.reverse(),
    ...(capStart ? cap(pts[0], tStart, w0).map((p) => p) : []),
  ];
  return smooth(outline, true);
}

/** A path that heads off from `start` at `headingDeg`, turning by `turnDeg` per unit length. */
function walk(start, headingDeg, length, turnAt, steps = 24) {
  const pts = [start];
  let h = rad(headingDeg);
  let p = start;
  const ds = length / steps;
  for (let i = 0; i < steps; i++) {
    h += rad(turnAt(i / steps)) * ds;
    p = add(p, scale([Math.cos(h), Math.sin(h)], ds));
    pts.push(p);
  }
  return pts;
}

/** A scalloped closed outline: bulges between consecutive points. */
function scallops(points, bulge) {
  const n = points.length;
  const cmds = [['M', points[0][0], points[0][1]]];
  let cx = 0;
  let cy = 0;
  for (const p of points) {
    cx += p[0] / n;
    cy += p[1] / n;
  }
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const m = scale(add(a, b), 0.5);
    const out = unit(sub(m, [cx, cy]));
    const chord = len(sub(b, a));
    const c = add(m, scale(out, chord * bulge));
    cmds.push(['Q', c[0], c[1], b[0], b[1]]);
  }
  cmds.push(['Z']);
  return { cmds };
}

function star(cx, cy, r, inner, points, rotDeg = -90) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const rr = i % 2 === 0 ? r : inner;
    const a = rad(rotDeg + (180 / points) * i);
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
  }
  return poly(pts);
}

/** Pointed leaf from base `p` along headingDeg. */
function leaf(p, headingDeg, length, width) {
  const t = dir(headingDeg);
  const nrm = [-t[1], t[0]];
  const pts = [];
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    pts.push(add(add(p, scale(t, u * length)), scale(nrm, Math.sin(Math.PI * u) * width)));
  }
  for (let i = steps - 1; i > 0; i--) {
    const u = i / steps;
    pts.push(add(add(p, scale(t, u * length)), scale(nrm, -Math.sin(Math.PI * u) * width)));
  }
  return smooth(pts, true);
}

// ------------------------------------------------------------------------------ the body

function angleDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

// Local outline offset of each body type for a family box (rx, ry), at angle th (screen
// angles: 0 = right, 90 deg = down). Each type keeps the family's proportions but has its own
// character: fuller, stretched, bottom-heavy, or kidney-dented.
function bodyLocal(typeId, rx, ry, th) {
  const c = Math.cos(th);
  const s = Math.sin(th);
  switch (typeId) {
    case 'round': {
      const r = Math.sqrt(rx * ry);
      return [lerp(rx, r, 0.6) * 1.02 * c, lerp(ry, r, 0.6) * 1.02 * s];
    }
    case 'oval':
      return rx >= ry ? [rx * 1.1 * c, ry * 0.8 * s] : [rx * 0.84 * c, ry * 1.08 * s];
    case 'pear': {
      const k = 1 + 0.3 * s;
      return [rx * 0.9 * c * k, ry * 1.06 * s];
    }
    default: {
      // bean: a dent in the top, toward the back.
      const dent = 1 - 0.3 * Math.exp(-((angleDiff(th, rad(-115)) / 0.42) ** 2));
      return [rx * 1.1 * c * dent, ry * 0.92 * s * dent];
    }
  }
}

function makeBody(layout, typeId) {
  const { cx, cy, rx, ry, tilt = 0 } = layout;
  const ca = Math.cos(rad(tilt));
  const sa = Math.sin(rad(tilt));
  const at = (deg, k = 1) => {
    const [x, y] = bodyLocal(typeId, rx, ry, rad(deg));
    return [cx + (x * ca - y * sa) * k, cy + (x * sa + y * ca) * k];
  };
  const normal = (deg) => {
    const t = unit(sub(at(deg + 1), at(deg - 1)));
    return [t[1], -t[0]];
  };
  const outline = [];
  for (let i = 0; i < 72; i++) outline.push(at(i * 5));
  // Vertical extent of the body (scaled by k toward the centre) at x.
  const span = (x, k = 1) => {
    const ring = k === 1 ? outline : outline.map((p) => add([cx, cy], scale(sub(p, [cx, cy]), k)));
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) {
        const y = a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
        lo = Math.min(lo, y);
        hi = Math.max(hi, y);
      }
    }
    return lo === Infinity ? null : [lo, hi];
  };
  const hspan = (y, k = 1) => {
    const ring = k === 1 ? outline : outline.map((p) => add([cx, cy], scale(sub(p, [cx, cy]), k)));
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) {
        const x = a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
        lo = Math.min(lo, x);
        hi = Math.max(hi, x);
      }
    }
    return lo === Infinity ? null : [lo, hi];
  };
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  return {
    at,
    normal,
    outline,
    span,
    hspan,
    center: [cx, cy],
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
    size: Math.sqrt(rx * ry) / 48,
  };
}

// ------------------------------------------------------------------------- family layouts
// Body box (cx, cy, rx, ry, tilt); where the face, mouth, antennae, back, tail and legs attach
// (angles on the body outline, rho = fraction of the way out from the centre); and the
// family's signature feature. Families with a head carry the face on it.
const LAYOUTS = {
  puff: {
    cx: 104,
    cy: 120,
    rx: 50,
    ry: 42,
    face: { deg: -28, rho: 0.5, s: 1 },
    mouth: { deg: 24, rho: 0.56, s: 1 },
    antenna: { deg: -70 },
    back: [196, 258],
    tail: { deg: 172, s: 1 },
    legs: [0.14, 0.84],
    sig: 'cheek',
  },
  long: {
    cx: 114,
    cy: 124,
    rx: 52,
    ry: 31,
    tilt: -4,
    face: { deg: -20, rho: 0.6, s: 0.9 },
    mouth: { deg: 18, rho: 0.6, s: 0.95 },
    antenna: { deg: -58 },
    back: [206, 270],
    tail: { deg: 180, s: 1.2 },
    legs: [0.1, 0.88],
    sig: 'belly',
  },
  stilt: {
    cx: 108,
    cy: 82,
    rx: 45,
    ry: 35,
    face: { deg: -26, rho: 0.5, s: 0.9 },
    mouth: { deg: 22, rho: 0.52, s: 0.95 },
    antenna: { deg: -72 },
    back: [196, 258],
    tail: { deg: 176, s: 1.05 },
    legs: [0.14, 0.86],
    sig: 'bib',
  },
  shell: {
    cx: 92,
    cy: 122,
    rx: 43,
    ry: 37,
    head: { deg: 14, k: 0.92, dx: 18, dy: 2, r: 26 },
    face: { dx: 3, dy: -7, s: 0.9 },
    mouth: { dx: 6, dy: 12, s: 0.96 },
    antenna: { deg: -80 },
    back: [200, 290],
    tail: { deg: 176, s: 0.95 },
    legs: [0.08, 0.8],
    sig: 'shell',
  },
  fuzz: {
    cx: 104,
    cy: 108,
    rx: 45,
    ry: 51,
    face: { deg: -24, rho: 0.48, s: 0.95 },
    mouth: { deg: 26, rho: 0.5, s: 1 },
    antenna: { deg: -76 },
    back: [188, 250],
    tail: { deg: 170, s: 1.12 },
    legs: [0.14, 0.86],
    sig: 'fringe',
  },
  snout: {
    cx: 94,
    cy: 118,
    rx: 46,
    ry: 38,
    face: { deg: -40, rho: 0.56, s: 0.9 },
    mouth: { snout: true, s: 0.9 },
    antenna: { deg: -84 },
    back: [196, 258],
    tail: { deg: 174, s: 1 },
    legs: [0.1, 0.84],
    sig: 'snout',
  },
  wobble: {
    cx: 104,
    cy: 100,
    rx: 39,
    ry: 53,
    tilt: 7,
    face: { deg: -36, rho: 0.46, s: 0.92 },
    mouth: { deg: 6, rho: 0.44, s: 0.96 },
    antenna: { deg: -84 },
    back: [176, 236],
    tail: { deg: 158, s: 0.95 },
    legs: [0.16, 0.84],
    sig: 'tummy',
  },
  fern: {
    cx: 94,
    cy: 128,
    rx: 46,
    ry: 33,
    head: { deg: -40, k: 0.86, dx: 18, dy: -12, r: 29 },
    face: { dx: 5, dy: -4, s: 0.92 },
    mouth: { dx: 8, dy: 13, s: 0.96 },
    antenna: { deg: -84 },
    back: [196, 262],
    tail: { deg: 178, s: 1 },
    legs: [0.1, 0.86],
    sig: 'leaves',
  },
};

// Gives the anchor points of a creature: face, mouth, antenna base and head.
function anchors(layout, body) {
  const out = {};
  if (layout.head) {
    const h = layout.head;
    const p = add(body.at(h.deg, h.k), [h.dx, h.dy]);
    out.head = { cx: p[0], cy: p[1], r: h.r };
    out.face = add(p, [layout.face.dx, layout.face.dy]);
    out.faceScale = layout.face.s;
    out.mouth = add(p, [layout.mouth.dx, layout.mouth.dy]);
    out.mouthScale = layout.mouth.s;
    const a = rad(layout.antenna.deg);
    out.antenna = [p[0] + Math.cos(a) * h.r * 0.8, p[1] + Math.sin(a) * h.r * 0.8];
  } else {
    out.face = body.at(layout.face.deg, layout.face.rho);
    out.faceScale = layout.face.s;
    out.antenna = body.at(layout.antenna.deg, 0.96);
    if (layout.mouth.snout) {
      const base = body.at(2, 0.78);
      out.snout = { base, tip: add(base, [42, 6]) };
      out.mouth = add(out.snout.tip, [-14, 13]);
    } else {
      out.mouth = body.at(layout.mouth.deg, layout.mouth.rho);
    }
    out.mouthScale = layout.mouth.s;
  }
  return out;
}

// ------------------------------------------------------------------------------ the parts

function bodyShape(body, variant) {
  if (variant === 0)
    return smooth(
      body.outline.filter((_, i) => i % 2 === 0),
      true
    );
  const pts = [];
  const lobes = 11;
  for (let i = 0; i < lobes; i++) pts.push(body.at((360 / lobes) * i + 7));
  return scallops(pts, 0.5);
}

// Places a local shape (u along the outline's tangent, v outward) at angle deg on the body.
function onOutline(body, deg, inset = 5) {
  const p = body.at(deg);
  const n = body.normal(deg);
  const t = [-n[1], n[0]];
  const base = sub(p, scale(n, inset));
  return (u, v) => add(base, add(scale(t, u), scale(n, v)));
}

function spread(from, to, count) {
  if (count === 1) return [(from + to) / 2];
  return Array.from({ length: count }, (_, i) => lerp(from, to, i / (count - 1)));
}

// Evenly spaced cell centres: n and n + 1 elements share no position, so a count change moves
// every element (a clear change at small sizes).
function centred(from, to, count) {
  return Array.from({ length: count }, (_, i) => lerp(from, to, (i + 0.5) / count));
}

function backShapes(body, layout, [t, v], pal) {
  const id = PART_TYPES.back[t].id;
  const [from, to] = layout.back;
  const s = Math.max(0.85, Math.min(1.1, body.size));
  const out = [];
  if (id === 'spines') {
    const count = v === 0 ? 3 : 4;
    const subs = centred(from - 6, to + 6, count).map((deg) => {
      const P = onOutline(body, deg);
      const h = 36 * s;
      return smooth(
        [P(-12, 0), P(-10, h * 0.45), P(-5, h), P(-1, h * 0.95), P(8, h * 0.4), P(12, 0)],
        true
      );
    });
    out.push({ subs, fill: pal.pale });
  } else if (id === 'fin') {
    const P = onOutline(body, (from + to) / 2, 6);
    const h = (v === 0 ? 40 : 62) * s;
    out.push({
      subs: [smooth([P(-32, 0), P(-18, h * 0.5), P(-10, h), P(-1, h * 0.82), P(20, 0)], true)],
      fill: mix(pal.base, INK, 0.66),
    });
  } else if (id === 'plates') {
    const count = v === 0 ? 3 : 4;
    const subs = centred(from - 12, to + 12, count).map((deg) => {
      const P = onOutline(body, deg);
      const w = (count === 3 ? 16 : 13.5) * s;
      const h = 40 * s;
      return smooth([P(-w, 0), P(-w * 0.95, h * 0.55), P(0, h), P(w * 0.95, h * 0.55), P(w, 0)]);
    });
    out.push({ subs, fill: BONE });
  } else if (id === 'tufts') {
    const count = v === 0 ? 2 : 3;
    const subs = [];
    for (const deg of centred(from - 14, to + 14, count)) {
      const P = onOutline(body, deg, 4);
      for (const lean of [-0.7, 0, 0.7]) {
        const tip = P(lean * 17 * s, (lean === 0 ? 38 : 29) * s);
        const base = P(lean * 4, 0);
        subs.push(tube([base, scale(add(base, tip), 0.5), tip], 9 * s, 1.8));
      }
    }
    out.push({ subs, fill: WHITE });
  } else {
    // sail: a membrane over the back with ribs and a wavy top.
    const h = (v === 0 ? 26 : 50) * s;
    const ribs = 5;
    const top = [];
    const bottom = [];
    for (let i = 0; i <= 12; i++) {
      const deg = lerp(from, to, i / 12);
      const P = onOutline(body, deg, 6);
      const dome = Math.sin(Math.PI * (i / 12)) ** 0.7;
      const rib = i % 3 === 0 ? 1 : 0.86;
      top.push(P(0, 6 + h * dome * rib));
      bottom.push(P(0, 0));
    }
    out.push({ subs: [smooth([...top, ...bottom.reverse()], true)], fill: pal.light });
    const ribSubs = spread(from + 8, to - 8, ribs - 2).map((deg) => {
      const P = onOutline(body, deg, 6);
      const i = Math.round(((deg - from) / (to - from)) * 12);
      const dome = Math.sin(Math.PI * (i / 12)) ** 0.7;
      return tube([P(0, 2), P(0, 6 + h * dome * 0.9)], 1.3, 0.9);
    });
    out.push({ subs: ribSubs, fill: pal.shade, sw: SW_FINE });
  }
  return out;
}

// Pattern positions as (angle on the outline, fraction of the way out), kept away from the face
// when the face is on the body.
const FREE_FACE = {
  spots: [
    [
      [200, 0.52],
      [150, 0.46],
      [248, 0.5],
    ],
    [
      [226, 0.66],
      [176, 0.66],
      [124, 0.58],
      [198, 0.24],
      [264, 0.3],
      [100, 0.4],
    ],
  ],
  rings: [
    [
      [205, 0.5],
      [140, 0.5],
    ],
    [
      [214, 0.56],
      [150, 0.55],
      [258, 0.48],
      [110, 0.5],
    ],
  ],
  patches: [
    [
      [210, 0.42],
      [128, 0.46],
    ],
    [
      [220, 0.5],
      [160, 0.5],
      [108, 0.46],
      [262, 0.44],
    ],
  ],
};

const FRECKLES = [
  [190, 0.55],
  [214, 0.42],
  [170, 0.4],
  [236, 0.6],
  [150, 0.62],
  [200, 0.25],
  [256, 0.4],
  [128, 0.45],
  [180, 0.68],
  [226, 0.18],
  [110, 0.62],
  [270, 0.58],
  [160, 0.18],
  [244, 0.3],
  [138, 0.28],
  [208, 0.7],
];

const BLOB = [1, 0.82, 1.08, 0.9, 1.12, 0.84, 1.02, 0.92];

function patternShapes(body, layout, anchor, [t, v], pal) {
  const id = PART_TYPES.pattern[t].id;
  const s = body.size;
  const faceX = layout.head ? Infinity : anchor.face[0] - 14 * anchor.faceScale;
  const subs = [];
  if (id === 'spots' || id === 'rings' || id === 'patches') {
    const spots = FREE_FACE[id][v];
    for (const [deg, rho] of spots) {
      const [x, y] = body.at(deg, rho);
      if (id === 'spots') subs.push(circle(x, y, (v === 0 ? 17 : 9) * s));
      if (id === 'rings') {
        const r = (v === 0 ? 16.5 : 13.5) * s;
        subs.push(circle(x, y, r), circle(x, y, r * 0.48, true));
      }
      if (id === 'patches') {
        const r = (v === 0 ? 19 : 15) * s;
        const pts = BLOB.map((k, i) => {
          const a = (TAU * i) / BLOB.length + deg / 57;
          return [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k * 0.85];
        });
        subs.push(smooth(pts, true));
      }
    }
  } else if (id === 'stripes') {
    const xs = v === 0 ? [-0.5, -0.12] : [-0.66, -0.4, -0.14, 0.12];
    const half = (body.maxX - body.minX) / 2;
    const midX = (body.maxX + body.minX) / 2;
    for (const u of xs) {
      const x = midX + u * half;
      if (x > faceX) continue;
      const sp = body.span(x, 0.84);
      if (!sp) continue;
      const [y0, y1] = sp;
      subs.push(
        tube(
          [
            [x + 3, y0 + 3],
            [x - 2, (y0 + y1) / 2],
            [x + 2, y1 - 3],
          ],
          (v === 0 ? 8 : 6.2) * s,
          (v === 0 ? 8 : 6.2) * s,
          { capStart: true }
        )
      );
    }
  } else if (id === 'zigzag') {
    const rows = v === 0 ? [-0.05] : [-0.36, 0.26];
    const halfH = (body.maxY - body.minY) / 2;
    const midY = (body.maxY + body.minY) / 2;
    for (const r of rows) {
      const y = midY + r * halfH;
      const sp = body.hspan(y, 0.8);
      if (!sp) continue;
      const x0 = sp[0] + 2;
      const x1 = Math.min(sp[1] - 2, faceX);
      if (x1 - x0 < 20) continue;
      const teeth = Math.max(3, Math.round((x1 - x0) / 13));
      const amp = 9 * s;
      const th = 7.5 * s;
      const top = [];
      const bot = [];
      for (let i = 0; i <= teeth; i++) {
        const x = lerp(x0, x1, i / teeth);
        const yy = y + (i % 2 === 0 ? -amp : amp);
        top.push([x, yy - th]);
        bot.push([x, yy + th]);
      }
      subs.push(poly([...top, ...bot.reverse()]));
    }
  } else {
    const count = v === 0 ? 5 : 18;
    for (const [deg, rho] of FRECKLES.slice(0, count)) {
      const [x, y] = body.at(deg, rho);
      subs.push(circle(x, y, (v === 0 ? 9.4 : 7) * s));
    }
  }
  // Two tones that stand clear of every family colour, so a pattern reads on light and dark bodies.
  const dark = mix(pal.base, INK, 0.8);
  const pale = mix(pal.base, '#ffffff', 0.72);
  const white = mix(pal.base, '#ffffff', 0.92);
  const fill = {
    spots: dark,
    stripes: pal.deep,
    rings: pal.light,
    zigzag: pal.deep,
    patches: white,
    freckles: pale,
  }[id];
  return subs.length ? [{ subs, sw: 3.3, fill }] : [];
}

function tailShapes(body, layout, [t, v], pal) {
  const id = PART_TYPES.tail[t].id;
  const ts = layout.tail.s;
  const start = body.at(layout.tail.deg, 0.97);
  const head = 200 + (layout.tail.deg - 180) * 0.5;
  const out = [];
  if (id === 'curl') {
    const turn = v === 0 ? 1 : -1;
    const center = walk(
      start,
      head - turn * 36,
      64 * ts,
      (u) => (u < 0.15 ? 0 : (turn * 13 * (u - 0.15)) / 0.85 / ts),
      30
    );
    out.push({ subs: [tube(center, 11, 5.5, { samples: 24 })], fill: pal.base });
  } else if (id === 'fluffy') {
    const stalkEnd = add(start, scale(dir(head + 10), 16 * ts));
    out.push({ subs: [tube([start, stalkEnd], 5, 4)], fill: pal.base });
    const puff = (c, r) => {
      const pts = [];
      for (let i = 0; i < 9; i++) pts.push(add(c, scale(dir((360 / 9) * i), r)));
      return scallops(pts, 0.28);
    };
    if (v === 0) out.push({ subs: [puff(add(stalkEnd, scale(dir(head + 10), 13)), 23)] });
    else {
      out.push({
        subs: [
          puff(add(stalkEnd, scale(dir(head + 52), 19)), 14.5),
          puff(add(stalkEnd, scale(dir(head - 40), 12)), 14.5),
        ],
      });
    }
    out[out.length - 1].fill = pal.pale;
  } else if (id === 'spade') {
    const center = walk(start, head + 18, 19 * ts, (u) => 4 * Math.sin(u * Math.PI * 2), 20);
    const tip = center[center.length - 1];
    const heading = unit(sub(tip, center[center.length - 3]));
    out.push({ subs: [tube(center, 4, 3)], fill: pal.base });
    const ang = (Math.atan2(heading[1], heading[0]) * 180) / Math.PI;
    if (v === 0) {
      out.push({ subs: [circle(...add(tip, scale(heading, 10)), 19)], fill: BONE });
    } else {
      const f = dir(ang);
      const nrm = [-f[1], f[0]];
      const P = (a, b) => add(tip, add(scale(f, a), scale(nrm, b)));
      out.push({ subs: [poly([P(-2, 0), P(14, 24), P(54, 0), P(14, -24)])], fill: BONE });
    }
  } else if (id === 'stub') {
    const h = v === 0 ? head + 42 : head - 42;
    const end = add(start, scale(dir(h), 38 * ts));
    out.push({
      subs: [tube([start, scale(add(start, end), 0.5), end], 15, 12)],
      fill: mix(pal.base, INK, 0.8),
    });
  } else if (id === 'fork') {
    const center = walk(start, head - 8, 22 * ts, () => 0, 8);
    const end = center[center.length - 1];
    out.push({ subs: [tube(center, 5, 4)], fill: pal.base });
    const angles = v === 0 ? [-30, 30] : [-42, 0, 42];
    const prongs = angles.map((a) => {
      const pEnd = add(end, scale(dir(head - 8 + a), 26));
      return tube([end, pEnd], 7.5, 3.5);
    });
    out.push({ subs: prongs, fill: pal.light });
  } else {
    // ribbon: a long wavy tail; one or two full waves.
    const waves = v === 0 ? 1 : 2;
    const L = 48 * ts;
    const pts = [];
    const f = dir(head);
    const nrm = [-f[1], f[0]];
    for (let i = 0; i <= 30; i++) {
      const u = i / 30;
      const amp = 15 * Math.min(1, u * 3);
      pts.push(add(start, add(scale(f, u * L), scale(nrm, amp * Math.sin(TAU * waves * u)))));
    }
    out.push({ subs: [tube(pts, 9, 4, { samples: 30 })], fill: pal.base });
  }
  return out;
}

function legShapes(body, layout, [t, v], pal) {
  const id = PART_TYPES.limbs[t].id;
  const pairs = v === 0 ? 2 : 3;
  const W = body.maxX - body.minX;
  const [a, b] = layout.legs;
  const xs = centred(body.minX + a * W, body.minX + b * W, pairs);
  const build = (x, ground, far) => {
    const sp = body.span(x) || [body.center[1], body.maxY];
    const top = [x, sp[1] - 9];
    const foot = [x, ground];
    const height = ground - top[1];
    const subs = [];
    if (id === 'stubby') {
      subs.push(tube([top, foot], 7, 7));
      subs.push(ellipse(x + 3, ground - 1, 10, 5));
    } else if (id === 'long') {
      const knee = [x - 7, top[1] + height * 0.5];
      subs.push(tube([top, knee, [x + 1, ground - 2]], 4.2, 3.4));
      subs.push(ellipse(x + 5, ground - 1.5, 8, 3.6));
    } else if (id === 'flippers') {
      const end = [x + 8, ground - 1];
      const nrm = unit([-(end[1] - top[1]), end[0] - top[0]]);
      const mid = scale(add(top, end), 0.5);
      subs.push(
        smooth(
          [
            add(top, scale(nrm, 5)),
            add(mid, scale(nrm, 8)),
            add(end, scale(nrm, 12)),
            add(end, [4, 3]),
            sub(end, scale(nrm, 12)),
            sub(mid, scale(nrm, 7)),
            sub(top, scale(nrm, 5)),
          ],
          true
        )
      );
    } else if (id === 'tentacles') {
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const u = i / 12;
        pts.push([
          x + 5 * Math.sin(u * Math.PI * 2.2) + (u > 0.8 ? (u - 0.8) * 40 : 0),
          lerp(top[1], ground - 3, u),
        ]);
      }
      subs.push(tube(pts, 6, 1.6, { samples: 18 }));
    } else {
      subs.push(tube([top, [x, ground - 3]], 2.4, 2.4));
      subs.push(ellipse(x, ground - 1.5, 7, 2.8));
    }
    return { subs, fill: far ? pal.shade : pal.base };
  };
  const farShapes = { subs: [], fill: pal.shade };
  const nearShapes = { subs: [], fill: pal.base };
  for (const x of xs) farShapes.subs.push(...build(x + 9, GROUND - 5, true).subs);
  for (const x of xs) nearShapes.subs.push(...build(x, GROUND, false).subs);
  return [farShapes, nearShapes];
}

const ANTENNA_LEAN = { bobble: 0, curly: 16, fern: -18, horn: -14, feeler: -30, star: 28 };

function antennaShapes(anchor, [t, v], pal) {
  const id = PART_TYPES.antennae[t].id;
  // Two antennae sit apart from where a single one sits, so the count change moves them all.
  const placements =
    v === 0
      ? [[anchor.antenna, -84]]
      : [
          [add(anchor.antenna, [-9, 5]), -116],
          [add(anchor.antenna, [9, 5]), -60],
        ];
  const stalks = [];
  const tips = [];
  const ribs = [];
  // Each type leans its own way, so two types rarely cover the same pixels.
  const off = ANTENNA_LEAN[id];
  for (const [base, h0] of placements) {
    const lean = h0 < -90 ? -1 : 1;
    const h = v === 0 ? h0 + off : h0 - lean * off;
    if (id === 'bobble') {
      const c = walk(base, h, 32, () => lean * 0.6, 10);
      stalks.push(tube(c, 3, 2.6));
      tips.push(circle(...add(c[c.length - 1], scale(dir(h), 7)), 12));
    } else if (id === 'curly') {
      const c = walk(base, h, 56, (u) => (u < 0.35 ? 0 : (lean * 24 * (u - 0.35)) / 0.65), 24);
      stalks.push(tube(c, 7, 4, { samples: 22 }));
    } else if (id === 'fern') {
      const c = walk(base, h, 14, () => 0, 4);
      const end = c[c.length - 1];
      stalks.push(tube(c, 2.4, 2.2));
      tips.push(leaf(end, h + lean * 6, 40, 17));
      ribs.push(tube([end, add(end, scale(dir(h + lean * 6), 22))], 0.9, 0.5));
    } else if (id === 'horn') {
      const c = walk(base, h + 8 * lean, 44, () => -lean * 2, 10);
      tips.push(tube(c, 13, 1.6));
    } else if (id === 'feeler') {
      const c = walk(base, h, 54, (u) => (u > 0.7 ? lean * 9 : lean * 0.8), 18);
      stalks.push(tube(c, 3, 2, { samples: 16 }));
      tips.push(circle(...c[c.length - 1], 5.5));
    } else {
      const c = walk(base, h, 28, () => lean * 0.4, 8);
      stalks.push(tube(c, 3, 2.6));
      const end = add(c[c.length - 1], scale(dir(h), 8));
      tips.push(star(end[0], end[1], 20, 8, 5, h));
    }
  }
  const tipFill = { bobble: BOBBLE, fern: LEAF, horn: BONE, feeler: pal.deep, star: STAR }[id];
  const out = [];
  if (stalks.length) out.push({ subs: stalks, fill: pal.shade });
  if (tips.length) out.push({ subs: tips, fill: tipFill });
  if (ribs.length) out.push({ subs: ribs, fill: mix(LEAF, INK, 0.4), sw: 1 });
  return out;
}

function eyeShapes(anchor, [t, v], pal) {
  const id = PART_TYPES.eyes[t].id;
  const s = anchor.faceScale;
  const [fx, fy] = anchor.face;
  const three = v === 1;
  const r = (three ? 13.5 : 16.5) * s;
  let centres = three
    ? [
        [fx - 30 * s, fy + 7 * s],
        [fx, fy - 12 * s],
        [fx + 30 * s, fy + 7 * s],
      ]
    : [
        [fx - 18 * s, fy - 1 * s],
        [fx + 18 * s, fy - 1 * s],
      ];
  const out = [];
  if (id === 'stalk') {
    const tops = centres.map(([x, y], i) => {
      const lean = three ? (i - 1) * 16 : i === 0 ? -12 : 12;
      return add([x, y], scale(dir(-90 + lean), 18 * s));
    });
    out.push({
      subs: centres.map((c, i) => tube([add(c, [0, 4]), tops[i]], 2.6 * s, 2.2 * s)),
      fill: pal.shade,
    });
    centres = tops;
  }
  if (id === 'slit') {
    out.push({
      subs: centres.map(([x, y]) => ellipse(x, y, r * 1.28, r * 0.94)),
      fill: IRIS_DEEP,
    });
    out.push({
      subs: centres.map(([x, y]) => ellipse(x + 1, y, r * 0.24, r * 0.72)),
      fill: INK,
      sw: 1.2,
    });
    return out;
  }
  if (id === 'starry') {
    out.push({
      subs: centres.map(([x, y]) => star(x, y, r * 1.3, r * 0.64, 5, -90)),
      fill: STAR,
    });
    out.push({ subs: centres.map(([x, y]) => circle(x, y + r * 0.1, r * 0.34)), fill: INK, sw: 1 });
    return out;
  }
  out.push({ subs: centres.map(([x, y]) => circle(x, y, r)), fill: WHITE });
  const py = id === 'sleepy' ? r * 0.25 : 0;
  out.push({
    subs: centres.flatMap(([x, y]) => [
      circle(x + r * 0.15, y + py, r * 0.55),
      circle(x + r * 0.32, y + py - r * 0.2, r * 0.18, true),
    ]),
    fill: INK,
    sw: 1.2,
  });
  if (id === 'sleepy') {
    // Heavy upper lids: the top half of each eye, closed down past the middle.
    out.push({
      subs: centres.map(([x, y]) => {
        const pts = [];
        for (let i = 0; i <= 10; i++) {
          const a = Math.PI + (Math.PI * i) / 10;
          pts.push([x + Math.cos(a) * (r + 0.6), y + Math.sin(a) * (r + 0.6)]);
        }
        pts.push([x + r * 0.75, y + r * 0.78], [x - r * 0.75, y + r * 0.78]);
        return smooth(pts, true);
      }),
      fill: pal.deep,
    });
  }
  return out;
}

function mouthShapes(anchor, [t, v], pal) {
  const id = PART_TYPES.mouth[t].id;
  const s = anchor.mouthScale * 1.4;
  const [mx, my] = anchor.mouth;
  const P = (x, y) => [mx + x * s, my + y * s];
  const open = v === 0;
  const out = [];
  // Open mouths are large dark shapes and closed ones are lines, so the variant is visible.
  const gape = (w, d) =>
    smooth([P(-w, -3), P(0, 0), P(w, -3), P(w * 0.68, d * 0.62), P(0, d), P(-w * 0.68, d * 0.62)]);
  if (id === 'smile') {
    if (open) {
      out.push({ subs: [gape(21, 26)], fill: MOUTH_DARK });
      out.push({ subs: [ellipse(...P(1, 17), 10 * s, 6 * s)], fill: TONGUE, sw: SW_FINE });
    } else {
      out.push({
        subs: [smooth([P(-22, -4), P(0, 6), P(22, -4), P(0, 14)], true)],
        fill: TONGUE,
      });
    }
  } else if (id === 'beak') {
    if (open) {
      out.push({ subs: [poly([P(-6, -3), P(22, 0), P(14, 24), P(-4, 18)])], fill: MOUTH_DARK });
      out.push({
        subs: [
          smooth([P(-8, -12), P(12, -11), P(30, -5), P(12, -1), P(-6, 1)], true),
          smooth([P(-6, 8), P(8, 12), P(22, 30), P(4, 22), P(-6, 18)], true),
        ],
        fill: BEAK,
      });
    } else {
      out.push({
        subs: [smooth([P(-8, -10), P(14, -7), P(29, 1), P(14, 8), P(-8, 10)], true)],
        fill: BEAK,
      });
      out.push({ subs: [tube([P(-6, 0), P(28, 1)], 0.8, 0.6)], fill: INK, sw: 1 });
    }
  } else if (id === 'fangs') {
    const fang = (x, y0, w, h) => poly([P(x - w, y0), P(x + w, y0), P(x, y0 + h)]);
    if (open) {
      out.push({ subs: [gape(21, 25)], fill: MOUTH_DARK });
      out.push({
        subs: [-15, -5, 5, 15].map((x) => fang(x, -3, 5, 15)),
        fill: WHITE,
        sw: SW_FINE,
      });
    } else {
      out.push({
        subs: [smooth([P(-22, -4), P(0, 4), P(22, -4), P(0, 8)], true)],
        fill: MOUTH_DARK,
      });
      out.push({ subs: [fang(-11, 0, 7, 22), fang(11, 0, 7, 22)], fill: WHITE, sw: SW_FINE });
    }
  } else if (id === 'tube') {
    if (open) {
      // A trumpet that flares into a wide dark opening.
      out.push({
        subs: [
          smooth([P(-6, -8), P(12, -9), P(26, -20), P(32, 0), P(26, 20), P(12, 9), P(-6, 8)], true),
        ],
        fill: pal.light,
      });
      out.push({ subs: [ellipse(...P(28, 0), 6 * s, 16 * s)], fill: MOUTH_DARK });
    } else {
      out.push({
        subs: [smooth([P(-6, -7), P(16, -6), P(24, 0), P(16, 6), P(-6, 7)], true)],
        fill: pal.light,
      });
      out.push({
        subs: [tube([P(21, -3), P(21, 3)], 0.9, 0.9, { capStart: true })],
        fill: INK,
        sw: 1,
      });
    }
  } else if (open) {
    out.push({ subs: [ellipse(...P(0, 6), 18 * s, 19 * s)], fill: pal.light });
    out.push({ subs: [ellipse(...P(0, 6), 12 * s, 13 * s)], fill: MOUTH_DARK });
    out.push({ subs: [ellipse(...P(0, 13), 7 * s, 4 * s)], fill: TONGUE, sw: SW_FINE });
  } else {
    out.push({ subs: [circle(...P(0, 3), 12 * s)], fill: pal.light });
    out.push({ subs: [circle(...P(0, 3), 4 * s)], fill: MOUTH_DARK, sw: SW_FINE });
  }
  return out;
}

// The family's fixed features, split into what sits behind the body and what sits in front.
function signature(layout, body, anchor, pal) {
  const behind = [];
  const inside = [];
  const front = [];
  const arc = (from, to, kOut, kIn) => {
    const pts = [];
    for (let i = 0; i <= 10; i++) pts.push(body.at(lerp(from, to, i / 10), kOut));
    for (let i = 10; i >= 0; i--) pts.push(body.at(lerp(from, to, i / 10), kIn));
    return smooth(pts, true);
  };
  switch (layout.sig) {
    case 'cheek': {
      const s = anchor.faceScale;
      front.push({
        subs: [ellipse(anchor.face[0] + 17 * s, anchor.face[1] + 16 * s, 7, 4.6)],
        fill: BLUSH,
        sw: SW_FINE,
      });
      break;
    }
    case 'belly':
      inside.push({ subs: [arc(28, 152, 0.84, 0.4)], fill: pal.pale });
      break;
    case 'bib':
      inside.push({ subs: [arc(34, 132, 0.86, 0.42)], fill: pal.pale });
      break;
    case 'shell': {
      inside.push({ subs: [arc(6, 174, 0.97, 0.78)], fill: pal.light });
      const h = anchor.head;
      front.push({ subs: [circle(h.cx, h.cy, h.r)], fill: pal.base, sw: SW_BODY });
      break;
    }
    case 'fringe': {
      const pts = [];
      const teeth = 14;
      for (let i = 0; i <= teeth * 2; i++) {
        const deg = lerp(12, 168, i / (teeth * 2));
        pts.push(body.at(deg, i % 2 === 0 ? 0.9 : 1.17));
      }
      pts.push(body.at(150, 0.6), body.at(30, 0.6));
      behind.push({ subs: [poly(pts)], fill: pal.shade });
      // A fur tuft on the crown.
      const P = onOutline(body, -100, 3);
      behind.push({
        subs: [-0.5, 0.1, 0.7].map((lean) => tube([P(lean * 4, 0), P(lean * 12, 16)], 3.6, 1)),
        fill: pal.shade,
      });
      break;
    }
    case 'snout': {
      const { base, tip } = anchor.snout;
      front.push({
        subs: [tube([base, add(scale(add(base, tip), 0.5), [0, -3]), tip], 13, 10)],
        fill: pal.base,
        sw: SW_BODY,
      });
      front.push({ subs: [ellipse(tip[0] + 7, tip[1] - 1, 6.5, 5.5)], fill: INK });
      break;
    }
    case 'tummy': {
      const pts = [];
      for (let i = 0; i < 24; i++) pts.push(add(body.at(i * 15, 0.56), [5, 12]));
      inside.push({ subs: [smooth(pts, true)], fill: pal.pale });
      break;
    }
    case 'leaves': {
      const h = anchor.head;
      const c = [h.cx, h.cy];
      behind.push({
        subs: [
          leaf(add(c, scale(dir(200), h.r * 0.7)), 150, 34, 9),
          leaf(add(c, scale(dir(230), h.r * 0.7)), 205, 30, 8),
        ],
        fill: LEAF,
      });
      front.push({ subs: [circle(h.cx, h.cy, h.r)], fill: pal.base, sw: SW_BODY });
      break;
    }
    default:
      break;
  }
  return { behind, inside, front };
}

// ------------------------------------------------------------------------------ assembly

const fmt = (n) => {
  const v = Math.round(n * 10) / 10;
  return Object.is(v, -0) ? '0' : String(v);
};

function toD(subs) {
  return subs
    .map(({ cmds }) =>
      cmds.map(([c, ...nums]) => (nums.length ? `${c}${nums.map(fmt).join(' ')}` : c)).join('')
    )
    .join('');
}

function extendBox(box, subs) {
  for (const { cmds } of subs) {
    for (const [, ...nums] of cmds) {
      for (let i = 0; i + 1 < nums.length; i += 2) {
        box.x0 = Math.min(box.x0, nums[i]);
        box.x1 = Math.max(box.x1, nums[i]);
        box.y0 = Math.min(box.y0, nums[i + 1]);
        box.y1 = Math.max(box.y1, nums[i + 1]);
      }
    }
  }
}

function build(c) {
  const family = FAMILIES[c.family];
  const layout = LAYOUTS[family.posture];
  const pal = palette(c.family);
  const bodyType = PART_TYPES.body[c.parts.body[0]].id;
  const body = makeBody(layout, bodyType);
  const anchor = anchors(layout, body);
  const sig = signature(layout, body, anchor, pal);

  const layers = [];
  const push = (part, list, defaults = {}) => {
    for (const s of list) layers.push({ part, fill: defaults.fill, sw: defaults.sw ?? SW, ...s });
  };
  push('tail', tailShapes(body, layout, c.parts.tail, pal), { fill: pal.base });
  const [farLegs, nearLegs] = legShapes(body, layout, c.parts.limbs, pal);
  push('limbs', [farLegs]);
  push('back', backShapes(body, layout, c.parts.back, pal));
  const onHead = Boolean(anchor.head);
  const antennae = antennaShapes(anchor, c.parts.antennae, pal);
  if (!onHead) push('antennae', antennae);
  push('family', sig.behind);
  push('limbs', [nearLegs]);
  push('body', [{ subs: [bodyShape(body, c.parts.body[1])], fill: pal.base, sw: SW_BODY }]);
  push('family', sig.inside, { sw: SW_FINE });
  push('pattern', patternShapes(body, layout, anchor, c.parts.pattern, pal), { fill: pal.shade });
  if (onHead) push('antennae', antennae);
  push('family', sig.front);
  push('eyes', eyeShapes(anchor, c.parts.eyes, pal));
  push('mouth', mouthShapes(anchor, c.parts.mouth, pal));

  const boxes = {};
  const raw = {};
  for (const part of PARTS)
    raw[part] = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const shapes = layers.map((l) => {
    if (raw[l.part]) extendBox(raw[l.part], l.subs);
    return Object.freeze({
      part: l.part,
      d: toD(l.subs),
      fill: l.fill,
      stroke: INK,
      strokeWidth: l.sw,
    });
  });
  for (const part of PARTS) {
    const b = raw[part];
    const pad = 3;
    boxes[part] = Object.freeze({
      x: Math.round(b.x0 - pad),
      y: Math.round(b.y0 - pad),
      w: Math.round(b.x1 - b.x0 + 2 * pad),
      h: Math.round(b.y1 - b.y0 + 2 * pad),
    });
  }
  return Object.freeze({
    viewBox: VIEW_BOX,
    shapes: Object.freeze(shapes),
    boxes: Object.freeze(boxes),
  });
}

// ------------------------------------------------------------------------------ memo (LRU)

// Enough for the creatures a stage, a review card and the next draw use at once; an older one
// (a review's earlier creature) is just drawn again. A bigger cache only held on to memory
// (about 100 KB a drawing).
export const ART_CACHE_SIZE = 24;
const cache = new Map();

/** Creature -> { viewBox, shapes, boxes }. Memoised by code (least recently used, capped). */
export function creatureShapes(c) {
  const code = encode(c);
  const hit = cache.get(code);
  if (hit) {
    cache.delete(code);
    cache.set(code, hit);
    return hit;
  }
  const art = build(c);
  cache.set(code, art);
  if (cache.size > ART_CACHE_SIZE) cache.delete(cache.keys().next().value);
  return art;
}

/** For tests: how many drawings are cached. */
export function artCacheSize() {
  return cache.size;
}
