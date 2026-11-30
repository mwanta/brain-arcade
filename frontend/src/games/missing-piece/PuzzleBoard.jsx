import { memo, useLayoutEffect, useRef } from 'react';
import { describeCell } from './attributes.js';
import Icon from './Icons.jsx';
import Piece from './Piece.jsx';

export const reducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

const box = (r) => ({ left: r.left, top: r.top, width: r.width, height: r.height });

/**
 * Where the slot's fill and each option's face are on screen, for slideIntoSlot. Reads layout,
 * so call it only when layout is clean (a ResizeObserver callback), never right after a commit.
 */
export function measureSlide(root) {
  const slot = root?.querySelector('.mp-slot');
  if (!slot) return null;
  const s = slot.getBoundingClientRect();
  const faces = {};
  for (const button of root.querySelectorAll('button[data-mp-option]')) {
    const face = button.querySelector('.mp-option-face');
    if (face) faces[button.dataset.mpOption] = box(face.getBoundingClientRect());
  }
  return {
    // The fill is position: absolute; inset: 0, so it covers the slot inside its border.
    slot: {
      left: s.left + slot.clientLeft,
      top: s.top + slot.clientTop,
      width: slot.clientWidth,
      height: slot.clientHeight,
    },
    faces,
    reduce: reducedMotion(),
  };
}

/**
 * Keeps measureSlide(root) current while `active`: a ResizeObserver on the stage, board and
 * tray measures once after they first lay out and again whenever they change size. Its
 * callbacks run after layout, so the reads are free and answering never forces a layout.
 * `key` (the puzzle) starts a new measurement.
 *
 * @returns {{ current: object | null }}
 */
export function useSlideGeometry(rootRef, active, key) {
  const geometry = useRef(null);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!active || !root) return undefined;
    geometry.current = null;
    if (typeof ResizeObserver !== 'function') return undefined;
    const observer = new ResizeObserver(() => {
      geometry.current = measureSlide(root);
    });
    root.querySelectorAll('.mp-stage, .mp-board, .mp-tray').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [rootRef, active, key]);
  return geometry;
}

/**
 * FLIP: slides the piece now drawn in the slot from where option `choice` sat, using rects
 * measured before the answer (useSlideGeometry), then lets the Web Animations API run it on the
 * compositor. Without a measurement it reads the rects itself. With reduced motion it only
 * fades in.
 */
export function slideIntoSlot(root, choice, geometry = null) {
  const to = root?.querySelector('.mp-slot-fill');
  if (!to || typeof to.animate !== 'function') return;
  const g = geometry ?? measureSlide(root);
  const a = g?.faces[choice];
  const b = g?.slot;
  if (!g || g.reduce || !a || !b.width || !b.height) {
    to.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
    return;
  }
  const dx = a.left - b.left;
  const dy = a.top - b.top;
  to.animate(
    [
      {
        transform: `translate(${dx}px, ${dy}px) scale(${a.width / b.width}, ${a.height / b.height})`,
      },
      { transform: 'none' },
    ],
    { duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
  );
}

// The eight given cells. They never change during a puzzle, so answering skips them.
const GivenCells = memo(function GivenCells({ cells }) {
  return cells.slice(0, 8).map((cell, i) => (
    <div
      key={i}
      className="mp-cell"
      role="img"
      aria-label={`Row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}: ${describeCell(cell)}`}
    >
      <Piece cell={cell} />
    </div>
  ));
});

/**
 * The 3×3 grid. The bottom-right cell is the slot: a "?" while the puzzle is open, then the
 * answer once it is revealed. cells[8] is never drawn; the slot uses options[answerIndex].
 *
 * @param {{ puzzle: object, reveal?: null | 'correct' | 'answer', className?: string }} props
 *   `reveal` 'correct' shows the answer as the player's piece (the parent slides it in);
 *   'answer' shows it as the right answer after a miss.
 */
export default function PuzzleBoard({ puzzle, reveal = null, className = '' }) {
  const answer = puzzle.options[puzzle.answerIndex];
  return (
    <div
      className={`mp-board ${className}`}
      role="group"
      aria-label="Puzzle grid, 3 by 3. The bottom-right piece is missing."
    >
      <GivenCells cells={puzzle.cells} />
      <div
        className={`mp-cell mp-slot${reveal ? ` mp-slot--${reveal}` : ''}`}
        role="img"
        aria-label={
          reveal ? `Row 3, column 3: ${describeCell(answer)}` : 'Row 3, column 3: missing piece'
        }
      >
        {reveal ? (
          <>
            <span className="mp-slot-fill">
              <Piece cell={answer} />
            </span>
            <span className="mp-slot-badge">
              <Icon name="check" size={16} />
            </span>
          </>
        ) : (
          <span className="mp-slot-q" aria-hidden="true">
            ?
          </span>
        )}
      </div>
    </div>
  );
}
