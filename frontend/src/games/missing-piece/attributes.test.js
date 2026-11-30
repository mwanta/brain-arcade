import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import {
  ATTRIBUTES,
  CELL_BG,
  DOMAINS,
  INK_STROKE,
  LAYOUTS,
  NAMES,
  SHADE_FILLS,
  SHAPE_PATHS,
  SHAPE_POINTS,
  SIZE_PX,
  STROKE_PX,
  cellFigures,
  cellKey,
  describeCell,
} from './attributes.js';

const cell = (shape, count, size, shade, rotation) => ({ shape, count, size, shade, rotation });

function allCells() {
  const cells = [];
  for (const shape of DOMAINS.shape)
    for (const count of DOMAINS.count)
      for (const size of DOMAINS.size)
        for (const shade of DOMAINS.shade)
          for (const rotation of DOMAINS.rotation)
            cells.push(cell(shape, count, size, shade, rotation));
  return cells;
}

// sRGB colour maths (IEC 61966-2-1, D65) for CIELAB L* and WCAG contrast.
const linear = (hex) =>
  [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const luminance = (hex) => {
  const [r, g, b] = linear(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const labF = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
function lab(hex) {
  const [r, g, b] = linear(hex);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  return { L: 116 * labF(y) - 16, a: 500 * (labF(x) - labF(y)), b: 200 * (labF(y) - labF(z)) };
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
};

// Rasterise a polygon in the unit box on an n x n grid (even-odd rule).
function inside(points, x, y) {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
const rotate = (points, quarterTurns) =>
  points.map(([x, y]) => {
    let p = [x, y];
    for (let i = 0; i < quarterTurns; i++) p = [-p[1], p[0]]; // 90 degrees clockwise, y down
    return p;
  });
function raster(points, n = 96) {
  const bits = [];
  for (let row = 0; row < n; row++)
    for (let col = 0; col < n; col++)
      bits.push(inside(points, (col + 0.5) / n - 0.5, (row + 0.5) / n - 0.5));
  return bits;
}
// Share of the union covered by exactly one of the two shapes.
function difference(a, b) {
  let either = 0;
  let one = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] || b[i]) either++;
    if (a[i] !== b[i]) one++;
  }
  return one / either;
}

describe('attribute values', () => {
  it('lists five attributes with integer values and a name for every value', () => {
    expect(ATTRIBUTES).toEqual(['shape', 'count', 'size', 'shade', 'rotation']);
    expect(DOMAINS).toEqual({
      shape: [0, 1, 2, 3, 4],
      count: [1, 2, 3, 4],
      size: [0, 1, 2],
      shade: [0, 1, 2, 3, 4],
      rotation: [0, 1, 2, 3],
    });
    for (const attribute of ATTRIBUTES) {
      for (const value of DOMAINS[attribute]) {
        expect(Number.isInteger(value)).toBe(true);
        expect(typeof NAMES[attribute][value]).toBe('string');
      }
    }
    expect(NAMES.shape).toEqual(['triangle', 'teardrop', 'dome', 'arrowhead', 'house']);
    expect(NAMES.shade).toEqual(['white', 'light', 'medium', 'dark', 'black']);
    expect(NAMES.rotation).toEqual(['up', 'right', 'down', 'left']);
  });

  it('gives every one of the 1200 cells its own key and its own description', () => {
    const cells = allCells();
    expect(cells).toHaveLength(1200);
    expect(new Set(cells.map(cellKey)).size).toBe(1200);
    expect(new Set(cells.map(describeCell)).size).toBe(1200);
    expect(cellKey(cell(1, 2, 0, 3, 1))).toBe(cellKey({ ...cell(1, 2, 0, 3, 1) }));
  });

  it('describes cells in plain English with correct plurals', () => {
    expect(describeCell(cell(0, 1, 0, 0, 0))).toBe('one small white triangle pointing up');
    expect(describeCell(cell(2, 3, 2, 3, 3))).toBe('three large dark domes pointing left');
    expect(describeCell(cell(0, 2, 2, 3, 0))).toBe('two large dark triangles pointing up');
    expect(describeCell(cell(1, 3, 0, 0, 3))).toBe('three small white teardrops pointing left');
    expect(describeCell(cell(3, 1, 1, 4, 1))).toBe('one medium black arrowhead pointing right');
    // "mid-tone" keeps a medium shade apart from a medium size.
    expect(describeCell(cell(4, 4, 1, 2, 2))).toBe('four medium mid-tone houses pointing down');
  });
});

describe('colours', () => {
  it('steps the shades by at least 15 L* from white to black', () => {
    const L = SHADE_FILLS.map((hex) => lab(hex).L);
    expect(SHADE_FILLS).toHaveLength(5);
    expect(L[0]).toBeGreaterThan(99);
    for (let i = 1; i < L.length; i++) expect(L[i - 1] - L[i]).toBeGreaterThanOrEqual(15);
  });

  it('keeps the tinted shades on one indigo-slate hue', () => {
    const hues = SHADE_FILLS.slice(1).map((hex) => {
      const { a, b } = lab(hex);
      return (Math.atan2(b, a) * 180) / Math.PI + 360;
    });
    for (const hue of hues) {
      expect(Math.abs(hue - hues[0])).toBeLessThan(6);
      expect(hue % 360).toBeGreaterThan(260); // blue-violet
      expect(hue % 360).toBeLessThan(300);
    }
  });

  it('draws outlines with at least 3:1 contrast against the cell background', () => {
    expect(CELL_BG).toBe('#fbfaf7');
    expect(contrast(INK_STROKE, CELL_BG)).toBeGreaterThanOrEqual(3);
    // The palest fill still needs its outline to be seen.
    expect(contrast(INK_STROKE, SHADE_FILLS[0])).toBeGreaterThanOrEqual(3);
  });

  it('keeps outlines at 3:1 on every background the stylesheet puts behind a piece', () => {
    // Cells, option faces and mini cells use --mp-paper; the revealed answer --mp-teal-soft.
    const css = readFileSync(new URL('./missingPiece.css', import.meta.url), 'utf8');
    const token = (name) => css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`))[1];
    expect(token('mp-paper').toLowerCase()).toBe(CELL_BG);
    for (const background of [token('mp-paper'), token('mp-teal-soft'), '#ffffff']) {
      expect(contrast(INK_STROKE, background)).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps neighbouring shades 15 L* apart in greyscale, for players who see no colour', () => {
    // A greyscale filter as browsers apply it (weights on the encoded sRGB values), and rod
    // vision (achromatopsia) from the scotopic luminance V' = -0.702 X + 1.039 Y + 0.433 Z.
    const filtered = (hex) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
      const grey = Math.round((0.2126 * r + 0.7152 * g + 0.0722 * b) * 255);
      return luminance(`#${grey.toString(16).padStart(2, '0').repeat(3)}`);
    };
    const scotopic = (hex) => {
      const [r, g, b] = linear(hex);
      const x = 0.4124 * r + 0.3576 * g + 0.1805 * b;
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const z = 0.0193 * r + 0.1192 * g + 0.9505 * b;
      return -0.702 * x + 1.039 * y + 0.433 * z;
    };
    const lightness = (y) => 116 * labF(y) - 16;
    for (const grey of [filtered, (hex) => scotopic(hex) / scotopic('#ffffff')]) {
      const L = SHADE_FILLS.map((hex) => lightness(grey(hex)));
      for (let i = 1; i < L.length; i++) expect(L[i - 1] - L[i]).toBeGreaterThanOrEqual(15);
    }
  });
});

describe('shapes', () => {
  it('fits each outline in the unit box, pointing up, mirrored left to right', () => {
    SHAPE_POINTS.forEach((points) => {
      for (const [x, y] of points) {
        expect(Math.abs(x)).toBeLessThanOrEqual(0.5);
        expect(Math.abs(y)).toBeLessThanOrEqual(0.5);
      }
      const shape = raster(points);
      const mirrored = raster(points.map(([x, y]) => [-x, y]));
      expect(difference(shape, mirrored)).toBeLessThan(0.02);
      // The top point is the highest part of the outline.
      expect(Math.min(...points.map(([, y]) => y))).toBeLessThan(-0.3);
    });
  });

  it('has no rotational symmetry, so all four directions look different', () => {
    SHAPE_POINTS.forEach((points) => {
      const turns = [0, 1, 2, 3].map((q) => raster(rotate(points, q)));
      for (let a = 0; a < 4; a++) {
        for (let b = a + 1; b < 4; b++)
          expect(difference(turns[a], turns[b])).toBeGreaterThan(0.15);
      }
    });
  });

  it('keeps every shape in every direction distinct from every other shape', () => {
    const drawn = SHAPE_POINTS.map((points) => [0, 1, 2, 3].map((q) => raster(rotate(points, q))));
    for (let s = 0; s < drawn.length; s++) {
      for (let t = s + 1; t < drawn.length; t++) {
        for (let q = 0; q < 4; q++) {
          for (let r = 0; r < 4; r++)
            expect(difference(drawn[s][q], drawn[t][r])).toBeGreaterThan(0.1);
        }
      }
    }
  });

  it('writes each path from the same outline points', () => {
    SHAPE_PATHS.forEach((d, i) => {
      const numbers = d.match(/-?\d+(\.\d+)?/g).map(Number);
      const points = SHAPE_POINTS[i];
      expect(numbers).toHaveLength(points.length * 2);
      points.forEach(([x, y], j) => {
        expect(numbers[2 * j]).toBeCloseTo(x, 3);
        expect(numbers[2 * j + 1]).toBeCloseTo(y, 3);
      });
      expect(d.startsWith('M')).toBe(true);
      expect(d.endsWith('Z')).toBe(true);
    });
  });
});

describe('cellFigures', () => {
  it('draws one figure per count with the cell shape, size, shade and direction', () => {
    const figures = cellFigures(cell(3, 3, 2, 4, 1));
    expect(figures).toHaveLength(3);
    for (const f of figures) {
      expect(f).toMatchObject({
        scale: SIZE_PX[2],
        rotationDeg: 90,
        d: SHAPE_PATHS[3],
        fill: SHADE_FILLS[4],
        stroke: INK_STROKE,
      });
      expect(f.strokeWidth * f.scale).toBeCloseTo(STROKE_PX, 1);
      expect(f.transform).toBe(`translate(${f.x} ${f.y}) rotate(90) scale(${SIZE_PX[2]})`);
    }
  });

  it('uses three sizes about 1.4x apart', () => {
    expect(SIZE_PX).toHaveLength(3);
    for (let i = 1; i < SIZE_PX.length; i++) {
      expect(SIZE_PX[i] / SIZE_PX[i - 1]).toBeGreaterThan(1.3);
      expect(SIZE_PX[i] / SIZE_PX[i - 1]).toBeLessThan(1.5);
    }
  });

  it('lays out 1 centred, 2 side by side, 3 in a triangle and 4 in quadrants', () => {
    expect(LAYOUTS[1]).toEqual([[50, 50]]);
    expect(new Set(LAYOUTS[2].map(([, y]) => y)).size).toBe(1);
    expect(LAYOUTS[3][0][0]).toBe(50);
    expect(LAYOUTS[3][1][1]).toBe(LAYOUTS[3][2][1]);
    expect(new Set(LAYOUTS[4].map(([x, y]) => `${x < 50}${y < 50}`)).size).toBe(4);
  });

  it('never overlaps figures or leaves the cell, at any count, size, shape or direction', () => {
    const margin = 1;
    const problems = [];
    for (const c of allCells()) {
      const boxes = cellFigures(c).map((f) => {
        const turned = rotate(SHAPE_POINTS[c.shape], c.rotation);
        const xs = turned.map(([x]) => f.x + x * f.scale);
        const ys = turned.map(([, y]) => f.y + y * f.scale);
        const half = STROKE_PX / 2;
        return {
          left: Math.min(...xs) - half,
          right: Math.max(...xs) + half,
          top: Math.min(...ys) - half,
          bottom: Math.max(...ys) + half,
        };
      });
      for (const box of boxes) {
        const inCell =
          box.left >= margin &&
          box.top >= margin &&
          box.right <= 100 - margin &&
          box.bottom <= 100 - margin;
        if (!inCell) problems.push(`${describeCell(c)} leaves the cell`);
      }
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i];
          const b = boxes[j];
          const apart =
            a.right + margin <= b.left ||
            b.right + margin <= a.left ||
            a.bottom + margin <= b.top ||
            b.bottom + margin <= a.top;
          if (!apart) problems.push(`${describeCell(c)}: figures ${i} and ${j} overlap`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});
