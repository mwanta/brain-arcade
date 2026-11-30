import { memo } from 'react';
import { cellFigures, cellKey } from './attributes.js';

/**
 * One grid cell's figures as an SVG on a 100×100 box. Decorative: the cell or button around it
 * carries the aria-label.
 */
function Piece({ cell, className = 'mp-piece' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      {cellFigures(cell).map((f, i) => (
        <path
          key={i}
          d={f.d}
          transform={f.transform}
          fill={f.fill}
          stroke={f.stroke}
          strokeWidth={f.strokeWidth}
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

// A piece only re-renders when its cell (or class) changes.
export default memo(
  Piece,
  (a, b) => a.className === b.className && cellKey(a.cell) === cellKey(b.cell)
);
