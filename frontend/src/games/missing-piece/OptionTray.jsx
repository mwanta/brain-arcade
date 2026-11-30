import { useMemo, useState } from 'react';
import { describeCell } from './attributes.js';
import Icon from './Icons.jsx';
import Piece from './Piece.jsx';

const NO_MARKS = {};

/**
 * The answer choices as buttons, numbered 1–8 for the keyboard. While `locked` they stay
 * focusable (aria-disabled) so focus is not lost, but clicks do nothing.
 *
 * @param {{
 *   options: object[], onPick: (index: number) => void, locked?: boolean,
 *   marks?: Record<number, 'taken' | 'wrong' | 'answer' | 'dim'>, covered?: boolean,
 *   trayRef?: object,
 * }} props `marks` styles options after an answer: 'taken' (slid into the grid), 'wrong' (the
 *   player's miss), 'answer' (the right one after a miss), 'dim' (the rest). `covered` means the
 *   feedback card has taken the tray's place: the tray fades out and is inert.
 */
export default function OptionTray({
  options,
  onPick,
  locked = false,
  marks = NO_MARKS,
  covered = false,
  trayRef,
}) {
  const labels = useMemo(
    () => options.map((cell, i) => `Option ${i + 1}: ${describeCell(cell)}`),
    [options]
  );
  // Inert only once faded out: making the whole tray inert restyles every option, so it waits
  // for the end of the fade rather than adding to the card's frame.
  const [faded, setFaded] = useState(false);
  return (
    <div
      ref={trayRef}
      className={`mp-tray${covered ? ' mp-tray--covered' : ''}`}
      data-count={options.length}
      role="group"
      aria-label={`Answer options. Press 1 to ${options.length}, or use the arrow keys.`}
      tabIndex={-1}
      inert={covered && faded ? '' : undefined}
      onAnimationEnd={(e) => {
        if (covered && e.target === e.currentTarget) setFaded(true);
      }}
    >
      {options.map((cell, i) => {
        const mark = marks[i];
        return (
          <button
            key={i}
            type="button"
            className={`mp-option${mark ? ` mp-option--${mark}` : ''}`}
            data-mp-option={i}
            aria-label={labels[i]}
            aria-keyshortcuts={String(i + 1)}
            aria-disabled={locked ? 'true' : undefined}
            onClick={() => {
              if (!locked) onPick(i);
            }}
          >
            <span className="mp-option-key" aria-hidden="true">
              {i + 1}
            </span>
            <span className="mp-option-face">
              <Piece cell={cell} />
            </span>
            {mark === 'wrong' && (
              <span className="mp-option-badge mp-option-badge--wrong">
                <Icon name="cross" size={16} />
              </span>
            )}
            {mark === 'answer' && (
              <span className="mp-option-badge mp-option-badge--answer">
                <Icon name="check" size={16} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
