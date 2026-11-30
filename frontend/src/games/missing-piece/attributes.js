// The five features of a cell, their values, and how a cell is drawn.

/** Attribute order used by rules, the solver and every Cell. */
export const ATTRIBUTES = ['shape', 'count', 'size', 'shade', 'rotation'];

/** The values each attribute can take. All values are integers. */
export const DOMAINS = {
  shape: [0, 1, 2, 3, 4],
  count: [1, 2, 3, 4],
  size: [0, 1, 2],
  shade: [0, 1, 2, 3, 4],
  rotation: [0, 1, 2, 3],
};

/** NAMES[attribute][value]. Count is keyed by the count itself (1-4). */
export const NAMES = {
  shape: ['triangle', 'teardrop', 'dome', 'arrowhead', 'house'],
  count: { 1: 'one', 2: 'two', 3: 'three', 4: 'four' },
  size: ['small', 'medium', 'large'],
  shade: ['white', 'light', 'medium', 'dark', 'black'],
  rotation: ['up', 'right', 'down', 'left'],
};

/** Ordinal attributes; rotation is cyclic (mod 4) and shape has no order. */
export const ORDINAL = { shape: false, count: true, size: true, shade: true, rotation: true };

/** The word used in sentences. "mid-tone" avoids "medium medium" next to the size. */
export function valueWord(attribute, value) {
  if (attribute === 'shade' && value === 2) return 'mid-tone';
  return NAMES[attribute][value];
}

export function plural(shapeValue, count) {
  const name = NAMES.shape[shapeValue];
  return count === 1 ? name : `${name}s`;
}

/** A string that is the same for equal cells and different otherwise. */
export function cellKey(cell) {
  return ATTRIBUTES.map((attribute) => cell[attribute]).join('-');
}

export function sameCell(a, b) {
  return ATTRIBUTES.every((attribute) => a[attribute] === b[attribute]);
}

/** Plain English, e.g. "two large dark triangles pointing up". */
export function describeCell(cell) {
  return [
    NAMES.count[cell.count],
    NAMES.size[cell.size],
    valueWord('shade', cell.shade),
    plural(cell.shape, cell.count),
    'pointing',
    NAMES.rotation[cell.rotation],
  ].join(' ');
}

// Drawing. Cells are 100x100 (viewBox "0 0 100 100").

/** Cell background; outlines and fills are checked against it. */
export const CELL_BG = '#fbfaf7';
/** Outline colour for every figure (about 16:1 against CELL_BG). */
export const INK_STROKE = '#1d1f2c';
/** One indigo-slate hue at CIELAB L* 100, 79, 60, 41 and 21. */
export const SHADE_FILLS = ['#ffffff', '#c1c2d5', '#8c8fab', '#5a5f80', '#2c314c'];
/** Outline width in cell units, the same for every size. */
export const STROKE_PX = 2;
/** Figure box edge in cell units: about 1.4x apart and the same at every count. */
export const SIZE_PX = [20, 28, 40];
/** Figure centres for counts 1-4: centred, side by side, a triangle, quadrants. */
export const LAYOUTS = {
  1: [[50, 50]],
  2: [
    [26, 50],
    [74, 50],
  ],
  3: [
    [50, 26],
    [26, 74],
    [74, 74],
  ],
  4: [
    [26, 26],
    [74, 26],
    [26, 74],
    [74, 74],
  ],
};

// Points on an arc of radius r around (cx, cy). Angle 0 is straight up and angles run clockwise.
function arc(cx, cy, r, fromDeg, toDeg, steps) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((fromDeg + ((toDeg - fromDeg) * i) / steps) * Math.PI) / 180;
    return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  });
}

// Teardrop: a circle with a point on top. The sides leave the circle at the tangent points.
const TEAR_R = 0.36;
const TEAR_CY = 0.14;
const TEAR_TANGENT = (Math.acos(TEAR_R / (TEAR_CY + 0.5)) * 180) / Math.PI;

/**
 * Outline points in a unit box centred on (0, 0), pointing up (y grows downwards). Each shape is
 * mirror-symmetric about the vertical axis and has no rotational symmetry.
 */
export const SHAPE_POINTS = [
  // triangle
  [
    [0, -0.5],
    [0.5, 0.42],
    [-0.5, 0.42],
  ],
  // teardrop
  [[0, -0.5], ...arc(0, TEAR_CY, TEAR_R, TEAR_TANGENT, 360 - TEAR_TANGENT, 16)],
  // dome: a half disc on a short base
  [[0.48, 0.34], [-0.48, 0.34], ...arc(0, 0.14, 0.48, -90, 90, 16)],
  // arrowhead
  [
    [0, -0.5],
    [0.46, 0.46],
    [0, 0.16],
    [-0.46, 0.46],
  ],
  // house
  [
    [0, -0.5],
    [0.46, -0.04],
    [0.46, 0.46],
    [-0.46, 0.46],
    [-0.46, -0.04],
  ],
];

const round3 = (n) => Math.round(n * 1000) / 1000 + 0;

/** SVG path data for each shape, in the same unit box as SHAPE_POINTS. */
export const SHAPE_PATHS = SHAPE_POINTS.map(
  (points) =>
    points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${round3(x)} ${round3(y)}`).join(' ') + ' Z'
);

/**
 * The figures that draw a cell. Render each as
 * `<path d={d} transform={transform} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />`
 * where transform is `translate(x y) rotate(rotationDeg) scale(scale)`. strokeWidth is in the
 * path's own units, so the drawn outline is STROKE_PX at every size.
 *
 * @param {{ shape: number, count: number, size: number, shade: number, rotation: number }} cell
 * @returns {Array<{ x: number, y: number, scale: number, rotationDeg: number, d: string,
 *   fill: string, stroke: string, strokeWidth: number, transform: string }>}
 */
export function cellFigures(cell) {
  const scale = SIZE_PX[cell.size];
  const rotationDeg = cell.rotation * 90;
  return LAYOUTS[cell.count].map(([x, y]) => ({
    x,
    y,
    scale,
    rotationDeg,
    d: SHAPE_PATHS[cell.shape],
    fill: SHADE_FILLS[cell.shade],
    stroke: INK_STROKE,
    strokeWidth: round3(STROKE_PX / scale),
    transform: `translate(${x} ${y}) rotate(${rotationDeg}) scale(${scale})`,
  }));
}
