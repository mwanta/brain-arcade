import { forwardRef } from 'react';
import { eventTime } from './useLookalikesGame.js';
import Icon from './Icons.jsx';

export const ANSWERS = [
  { response: 'new', label: 'New', keys: '1 N', hint: ['1', 'N'], action: 'answer-new' },
  {
    response: 'lookalike',
    label: 'Lookalike',
    keys: '2 L',
    hint: ['2', 'L'],
    action: 'answer-lookalike',
  },
  { response: 'seen', label: 'Seen', keys: '3 S', hint: ['3', 'S'], action: 'answer-seen' },
];

const inputFor = (pointerType) => (pointerType === 'mouse' ? 'click' : 'tap');

/**
 * New · Lookalike · Seen. Mouse and touch commit on pointerdown with the event's timeStamp;
 * Enter or Space on a focused button commits through its (keyboard) click.
 *
 * @param {{ onAnswer: (response: string, now: number, input: string) => void, live: boolean,
 *   picked: { response: string | null, correct: boolean } | null, describedBy?: string,
 *   inert?: boolean, spotlight?: string | null }} props `live` is true while a creature is
 *   waiting for an answer; `spotlight` names the answer to point at (the tutorial).
 */
const AnswerBar = forwardRef(function AnswerBar(
  { onAnswer, live, picked, describedBy, inert = false, spotlight = null },
  ref
) {
  return (
    <div
      ref={ref}
      className={`la-answers${live ? ' is-live' : ''}${spotlight ? ' has-spot' : ''}`}
      role="group"
      aria-label="Your answer: New, Lookalike or Seen"
      aria-describedby={describedBy}
      tabIndex={-1}
      inert={inert ? '' : undefined}
    >
      {ANSWERS.map((a) => {
        const isPicked = picked?.response === a.response;
        const state = isPicked ? (picked.correct ? ' is-right' : ' is-wrong') : '';
        const spot = spotlight === a.response ? ' is-spot' : '';
        return (
          <button
            key={a.response}
            type="button"
            className={`la-answer la-answer--${a.response}${state}${spot}`}
            data-la-action={a.action}
            aria-keyshortcuts={a.keys}
            aria-disabled={live ? undefined : 'true'}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              onAnswer(a.response, eventTime(e.nativeEvent), inputFor(e.pointerType));
            }}
            onClick={(e) => {
              // detail 0: activated from the keyboard (Enter or Space), not a pointer.
              if (e.detail === 0) onAnswer(a.response, eventTime(e.nativeEvent), 'key');
            }}
          >
            <span className="la-answer-icon">
              <Icon name={a.response} size={26} />
            </span>
            <span className="la-answer-label">{a.label}</span>
            <span className="la-answer-keys" aria-hidden="true">
              <kbd>{a.hint[0]}</kbd>
              <kbd>{a.hint[1]}</kbd>
            </span>
            {isPicked && (
              <span className="la-answer-mark" aria-hidden="true">
                <Icon name={picked.correct ? 'check' : 'cross'} size={14} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
});

export default AnswerBar;
