import { useEffect, useMemo, useRef } from 'react';
import Creature, { CreatureRings } from './Creature.jsx';
import Icon from './Icons.jsx';
import { specimenNumber } from './Stage.jsx';
import { changeClauses, describe, diffParts, distance } from './creatures.js';
import { listParts } from './tutorial.js';

export const ANSWER_WORDS = { new: 'New', lookalike: 'Lookalike', seen: 'Seen' };

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The one plain sentence of why, written to teach the rule: what made this creature New, Seen or
 * a Lookalike. `diffs` are the changed parts against `earlier` (see diffParts).
 */
export function whySentence(item, earlier, diffs) {
  if (item.type === 'new') return "Nothing earlier looked like this one, so it's New.";
  if (item.type === 'repeat') {
    return earlier
      ? `It's Seen: this is the very same creature as ${specimenNumber(earlier.index)}, part for part.`
      : "It's Seen: it's an exact repeat of one you met earlier.";
  }
  if (!earlier || diffs.length === 0) return "It's a Lookalike: it's close to an earlier creature.";
  if (diffs.length > 1) {
    return `It's a Lookalike: the ${listParts(diffs.map((d) => d.part))} changed, so it isn't an exact repeat.`;
  }
  const clause = changeClauses(earlier.creature, item.creature)[0];
  return clause
    ? `It's a Lookalike: ${clause}.`
    : `It's a Lookalike: the ${listParts([diffs[0].part])} changed.`;
}

/** A short tip, shown once a level has two or more slips of the same kind. */
export const TIPS = {
  new: 'Tip: unless you can match it to one particular earlier creature, answer New.',
  repeat: 'Tip: Seen means every part matches. Spot even one difference and it is a Lookalike.',
  lure: 'Tip: before you answer Seen, glance over each part once. Lookalikes change just one or two.',
};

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

function Specimen({ it, role, title, rings, descId, warm, dim = false, note = null }) {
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
    <figure className={`la-review-fig la-review-fig--${role}${dim ? ' is-dim' : ''}`}>
      <div className="la-review-art" {...labels}>
        <Creature creature={it.creature} code={it.code} />
        <CreatureRings creature={it.creature} parts={rings} />
      </div>
      <figcaption>
        <span className="la-review-tag">{title}</span> {specimenNumber(it.index)}
        {note && <span className="la-review-note"> {note}</span>}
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
 *   sameTypeSlips?: number, warm?: boolean }} props `sameTypeSlips`: slips of this kind of creature
 *   so far this level (this one included); two or more adds a tip. `warm`: a hidden copy drawn ahead of time to warm font and layout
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
  sameTypeSlips = 0,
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
            dim={item.type === 'new'}
            note={item.type === 'new' ? '(not the same)' : null}
          />
        )}
      </div>

      <div className="la-review-text">
        <p className="la-review-why" id={id('la-review-why')}>
          {why}
        </p>
        {sameTypeSlips >= 2 && TIPS[item.type] && (
          <p className="la-review-tip">{TIPS[item.type]}</p>
        )}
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
