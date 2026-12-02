import { memo } from 'react';
import { creatureShapes } from './creatureArt.js';

const INK = '#2b2d42';
const DEFAULT_STROKE_WIDTH = 3;

// A circle or ellipse may come as { cx, cy, r } / { cx, cy, rx, ry } or as an array.
function circleProps(c) {
  if (Array.isArray(c)) return { cx: c[0], cy: c[1], r: c[2] };
  return { cx: c.cx, cy: c.cy, r: c.r };
}
function ellipseProps(e) {
  if (Array.isArray(e)) return { cx: e[0], cy: e[1], rx: e[2], ry: e[3] };
  return { cx: e.cx, cy: e.cy, rx: e.rx, ry: e.ry, transform: e.transform };
}

function Shape({ shape }) {
  const paint = {
    fill: shape.fill ?? 'none',
    stroke: shape.stroke ?? INK,
    strokeWidth: shape.strokeWidth ?? shape.width ?? DEFAULT_STROKE_WIDTH,
    strokeLinejoin: 'round',
    strokeLinecap: 'round',
    opacity: shape.opacity,
    transform: shape.transform,
  };
  if (shape.d) return <path d={shape.d} {...paint} />;
  if (shape.circle) return <circle {...circleProps(shape.circle)} {...paint} />;
  if (shape.ellipse) {
    const { transform, ...geometry } = ellipseProps(shape.ellipse);
    return <ellipse {...geometry} {...paint} transform={paint.transform ?? transform} />;
  }
  return null;
}

/**
 * One creature as an inline SVG (creatureShapes from creatureArt.js), decorative: the element
 * around it carries role="img" and the labels. Memoised by `code`, so a creature that is
 * already on screen is never redrawn.
 *
 * @param {{ creature: object, code: string, className?: string }} props
 */
function CreatureSvg({ creature, className = '' }) {
  const art = creatureShapes(creature);
  return (
    <svg
      className={`la-creature ${className}`}
      viewBox={art.viewBox}
      aria-hidden="true"
      focusable="false"
    >
      {art.shapes.map((shape, i) => (
        <Shape key={i} shape={shape} />
      ))}
    </svg>
  );
}

const Creature = memo(CreatureSvg, (a, b) => a.code === b.code && a.className === b.className);
export default Creature;

const RING_PAD = 7;

/**
 * Rings drawn over a creature (same viewBox), one per changed part, numbered to match the list
 * on the review card.
 *
 * @param {{ creature: object, parts: string[] }} props `parts` in the order they are numbered.
 */
export function CreatureRings({ creature, parts, className = '' }) {
  if (!parts.length) return null;
  const art = creatureShapes(creature);
  return (
    <svg
      className={`la-rings ${className}`}
      viewBox={art.viewBox}
      aria-hidden="true"
      focusable="false"
    >
      {parts.map((part, i) => {
        const box = art.boxes?.[part];
        if (!box) return null;
        const cx = box.x + box.w / 2;
        const cy = box.y + box.h / 2;
        const rx = box.w / 2 + RING_PAD;
        const ry = box.h / 2 + RING_PAD;
        // The number sits on the ring's upper-left, pulled inside the viewBox.
        const bx = Math.max(11, Math.min(189, cx - rx * 0.72));
        const by = Math.max(11, Math.min(189, cy - ry * 0.72));
        return (
          <g key={part} className="la-ring">
            <ellipse className="la-ring-line" cx={cx} cy={cy} rx={rx} ry={ry} />
            <circle className="la-ring-badge" cx={bx} cy={by} r="10" />
            <text className="la-ring-num" x={bx} y={by} dy="0.36em" textAnchor="middle">
              {i + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
