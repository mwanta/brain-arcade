import { useEffect, useState } from 'react';
import Creature, { CreatureRings } from './Creature.jsx';
import { describe } from './creatures.js';
import Icon from './Icons.jsx';

const STAMPS = {
  new: { icon: 'new', text: 'Logged' },
  seen: { icon: 'seen', text: 'Seen it' },
  lookalike: { icon: 'lookalike', text: 'Lookalike caught' },
};

/** The stamp for a correct answer. */
export function Stamp({ response, warm = false }) {
  const stamp = STAMPS[response];
  if (!stamp) return null;
  return (
    <div
      className={`la-stamp la-stamp--${response}`}
      data-la-feedback={warm ? undefined : 'correct'}
    >
      <span className="la-stamp-burst" aria-hidden="true" />
      <Icon name="check" size={18} className="la-stamp-check" />
      <span>{stamp.text}</span>
      <Icon name={stamp.icon} size={18} />
    </div>
  );
}

export const specimenNumber = (index) => `No. ${String(index).padStart(2, '0')}`;

function idle(fn) {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(fn, { timeout: 200 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(fn, 32);
  return () => window.clearTimeout(id);
}

/**
 * The paper stage with two pre-mounted creature slots. The next creature is drawn into the
 * hidden slot ahead of time, so showing it is only a class (opacity) change.
 *
 * Only the visible slot carries role="img", data-la-creature and the labels.
 *
 * @param {{
 *   current: object | null, upcoming: object | null, visible: boolean, label: string,
 *   describedBy: string, stamp: string | null, timerMs: number | null, timerState: string,
 *   banner: ReactNode, corner: ReactNode, tag?: ReactNode,
 *   pair?: { item: object, rings: string[], relation: 'same' | 'changed' } | null,
 * }} props `pair` (the tutorial) shows an earlier creature beside this one, with the changed
 *   parts ringed on both. `stamp` is the response to stamp (correct answers only). `timerState` is
 *   'running' | 'frozen' | 'paused' | 'off'.
 */
export default function Stage({
  current,
  upcoming,
  visible,
  label,
  describedBy,
  stamp,
  timerMs,
  timerState,
  banner,
  corner,
  tag = null,
  pair = null,
  paused = false,
  hold = false,
}) {
  // Slot `active` shows `shown` (the current item); the other slot holds `other`.
  const [slots, setSlots] = useState({ active: 0, shown: current, other: null });
  if (current && current.key !== slots.shown?.key) {
    if (slots.other && slots.other.key === current.key) {
      setSlots({ active: 1 - slots.active, shown: current, other: slots.shown });
    } else {
      setSlots({ active: slots.active, shown: current, other: slots.other });
    }
  }

  // Draw the next creature into the hidden slot once the browser is idle.
  const upcomingKey = upcoming?.key ?? null;
  const otherKey = slots.other?.key ?? null;
  const shownKey = slots.shown?.key ?? null;
  useEffect(() => {
    if (!upcoming || upcomingKey === otherKey || upcomingKey === shownKey) return undefined;
    return idle(() =>
      setSlots((s) =>
        s.shown?.key === upcoming.key || s.other?.key === upcoming.key
          ? s
          : { ...s, other: upcoming }
      )
    );
  }, [upcoming, upcomingKey, otherKey, shownKey]);

  const contents = slots.active === 0 ? [slots.shown, slots.other] : [slots.other, slots.shown];
  const showing = visible && current && slots.shown?.key === current.key;
  const pairOn = pair && visible ? pair : null;
  // `hold`: the creature stays up (not announced) behind a review card, which cross-fades over it.
  const held = !showing && hold && !paused && current && slots.shown?.key === current.key;

  return (
    <div
      className={`la-stage${pairOn ? ' has-pair' : ''}${paused ? ' is-paused' : ''}`}
      aria-hidden={paused ? 'true' : undefined}
    >
      {timerState !== 'off' && timerMs ? (
        <div className={`la-timer la-timer--${timerState}`} aria-hidden="true">
          <div
            key={current?.key ?? 'none'}
            className="la-timer-fill"
            style={{ animationDuration: `${timerMs}ms` }}
          />
        </div>
      ) : null}
      {corner && <div className="la-stage-corner">{corner}</div>}
      {tag && <div className="la-stage-tag">{tag}</div>}
      {pairOn && (
        <div
          className="la-pair-ref"
          role="img"
          aria-label={`Earlier creature, ${specimenNumber(pairOn.item.index)}. ${describe(pairOn.item.creature)}`}
        >
          <div className="la-pair-art">
            <Creature creature={pairOn.item.creature} code={pairOn.item.code} />
            <CreatureRings
              className="la-rings--stage"
              creature={pairOn.item.creature}
              parts={pairOn.rings}
            />
          </div>
          <p className="la-pair-cap" aria-hidden="true">
            <span className="la-pair-tag">Earlier</span> {specimenNumber(pairOn.item.index)}
          </p>
        </div>
      )}
      <div className="la-slotcol">
        <div className="la-slots">
          {contents.map((it, i) => {
            const on = showing && i === slots.active;
            const lit = on || (held && i === slots.active);
            return (
              <div
                key={i}
                className={`la-slot${lit ? ' is-on' : ''}`}
                {...(on
                  ? {
                      role: 'img',
                      'data-la-creature': 'stage',
                      'data-la-code': it.code,
                      'aria-label': label,
                      'aria-describedby': describedBy,
                    }
                  : { 'aria-hidden': 'true' })}
              >
                {it && <Creature creature={it.creature} code={it.code} />}
              </div>
            );
          })}
          {pairOn?.rings.length > 0 && showing && (
            <CreatureRings
              className="la-rings--stage"
              creature={current.creature}
              parts={pairOn.rings}
            />
          )}
          {stamp && current && <Stamp key={current.key} response={stamp} />}
        </div>
        {pairOn && current && (
          <p className="la-pair-cap" aria-hidden="true">
            <span className="la-pair-tag la-pair-tag--now">This one</span>{' '}
            {specimenNumber(current.index)}
          </p>
        )}
      </div>
      {pairOn && (
        <span className="la-pair-badge" aria-hidden="true">
          {pairOn.relation === 'same' ? '=' : '≈'}
        </span>
      )}
      {banner}
    </div>
  );
}
