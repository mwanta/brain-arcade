import { useEffect, useMemo, useRef } from 'react';
import Creature, { CreatureRings } from './Creature.jsx';
import Icon from './Icons.jsx';
import { specimenNumber } from './Stage.jsx';
import { changeClauses, describe, diffParts, distance, explainAnswer } from './creatures.js';

export const ANSWER_WORDS = { new: 'New', lookalike: 'Lookalike', seen: 'Seen' };

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The one plain sentence of why (explainAnswer from creatures.js), plus, for a new creature
 * taken for an old one, how far the closest earlier creature was.
 */
export function whySentence(item, earlier, diffs) {
  // Several changes: a short sentence here, and the changes as a numbered list.
  if (item.type === 'lure' && diffs.length > 1) {
    return `It's a lookalike: ${diffs.length} parts changed.`;
  }
  if (item.type !== 'new') return explainAnswer(item, earlier?.creature ?? null);
  if (!earlier) return explainAnswer(item, null);
  const n = diffs.length;
  return `It was new. The closest earlier creature, ${specimenNumber(earlier.index)}, differs in ${n} ${n === 1 ? 'part' : 'parts'}.`;
}

/** The earlier creature to compare with: the source for a repeat or lure, else the closest. */
export function comparisonFor(item, earlierItems, findByIndex) {
  if (item.ref !== null && item.ref !== undefined) return findByIndex(item.ref);
  let best = null;
  let bestD = Infinity;
  for (const other of earlierItems) {
    if (other.index >= item.index) continue;
    const d = distance(other.creature, item.creature);
    if (d < bestD) {
      bestD = d;
      best = other;
    }
  }
  return best;
}

function Specimen({ it, role, title, rings, descId, warm }) {
  const labels = warm
    ? {}
    : {
        role: 'img',
        'data-la-creature': `review-${role}`,
        'data-la-code': it.code,
        'aria-label': `${title}, ${specimenNumber(it.index)}`,
        'aria-describedby': descId,
      };
  return (
    <figure className={`la-review-fig la-review-fig--${role}`}>
      <div className="la-review-art" {...labels}>
        <Creature creature={it.creature} code={it.code} />
        <CreatureRings creature={it.creature} parts={rings} />
      </div>
      <figcaption>
        <span className="la-review-tag">{title}</span> {specimenNumber(it.index)}
      </figcaption>
      <span id={warm ? undefined : descId} className="la-sr-only">
        {describe(it.creature)}
      </span>
    </figure>
  );
}

/**
 * After a slip: this creature beside the earlier one, the changed parts ringed and named, one
 * sentence of why, and Continue (enabled once `armed`).
 *
 * @param {{ item: object, earlier: object | null, feedback: object, armed: boolean,
 *   onContinue: () => void, action?: string, continueLabel?: string, note?: ReactNode,
 *   warm?: boolean }} props `warm`: a hidden copy drawn ahead of time to warm font and layout
 *   caches, with no focus, ids or data-la-* attributes.
 */
export default function ReviewCard({
  item,
  earlier,
  feedback,
  armed,
  onContinue,
  action = 'continue',
  continueLabel = 'Continue',
  note,
  warm = false,
}) {
  const buttonRef = useRef(null);
  useEffect(() => {
    if (warm) return undefined;
    const frame = requestAnimationFrame(() => buttonRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [item.key, warm]);
  const id = (name) => (warm ? undefined : name);

  const diffs = useMemo(
    () => (earlier ? diffParts(earlier.creature, item.creature) : []),
    [earlier, item]
  );
  const clauses = useMemo(
    () => (earlier && item.type === 'lure' ? changeClauses(earlier.creature, item.creature) : []),
    [earlier, item]
  );
  const rings = item.type === 'lure' ? diffs.map((d) => d.part) : [];
  const why = whySentence(item, earlier, diffs);
  const timedOut = feedback.timedOut;

  return (
    <section
      className="la-review"
      data-la-feedback={warm ? undefined : timedOut ? 'timeout' : 'slip'}
      aria-labelledby={id('la-review-title')}
    >
      <header className="la-review-head">
        <span className="la-review-icon" aria-hidden="true">
          <Icon name={timedOut ? 'clock' : 'cross'} size={20} />
        </span>
        <h2 id={id('la-review-title')} className="la-review-title">
          {timedOut ? 'Out of time' : 'Not quite'}
        </h2>
        <p className="la-review-answers">
          {!timedOut && (
            <span className="la-review-said">
              You said
              <b>
                <Icon name={feedback.response} size={16} /> {ANSWER_WORDS[feedback.response]}
              </b>
            </span>
          )}
          <span className="la-review-right">
            Answer
            <b>
              <Icon name={feedback.expected} size={16} /> {ANSWER_WORDS[feedback.expected]}
            </b>
          </span>
        </p>
      </header>

      <div className={`la-review-compare${earlier ? '' : ' is-single'}`}>
        <Specimen
          it={item}
          role="current"
          title="This one"
          rings={rings}
          descId="la-rv-now"
          warm={warm}
        />
        {earlier && (
          <Specimen
            it={earlier}
            role="earlier"
            title={item.type === 'new' ? 'Closest earlier' : 'Earlier'}
            rings={rings}
            descId="la-rv-then"
            warm={warm}
          />
        )}
      </div>

      <div className="la-review-text">
        <p className="la-review-why" id={id('la-review-why')}>
          {why}
        </p>
        {clauses.length > 1 && (
          <ol className="la-review-diffs">
            {clauses.map((clause, i) => (
              <li key={clause}>
                <span className="la-review-num" aria-hidden="true">
                  {i + 1}
                </span>
                <span>{capital(clause)}</span>
              </li>
            ))}
          </ol>
        )}
        {note}
        <button
          ref={buttonRef}
          type="button"
          className="la-btn la-btn-primary la-review-next"
          data-la-action={warm ? undefined : action}
          aria-disabled={armed ? undefined : 'true'}
          aria-describedby={id('la-review-why')}
          onClick={() => armed && onContinue()}
        >
          {continueLabel}
          <Icon name="arrow" size={18} />
        </button>
      </div>
    </section>
  );
}
