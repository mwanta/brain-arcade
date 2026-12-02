import { useEffect, useRef } from 'react';
import { LevelTrail, habitatFor } from './Habitats.jsx';
import Icon from './Icons.jsx';
import { LEVEL_IDEAS, levelChanges } from './settings.js';

/** A line on what each level's one new idea (LEVEL_IDEAS, settings.js) means. */
const IDEA_LINES = {
  1: 'Lookalikes differ from their twin in three parts. Warm up your eye.',
  2: 'Some lookalikes now change only two parts.',
  3: 'Twins can come back after more creatures in between.',
  4: 'Some lookalikes differ by one big part: body, back, pattern, tail or legs.',
  5: 'Fewer kinds of creature, so more of them share a body plan.',
  6: 'Some lookalikes swap one small part: antennae, eyes or mouth.',
  7: 'Every lookalike changes just one small part. Look closely.',
  8: 'Some lookalikes change one tiny detail, like a spine count or a tail tip.',
  9: 'Just two kinds of creature this level. Details are everything.',
  10: 'Every lookalike is a tiny tweak, and twins return after the longest gaps.',
};

export const levelIdea = (levelNumber) => LEVEL_IDEAS[levelNumber] ?? '';

const seconds = (ms) => `${(ms / 1000).toFixed(ms % 1000 ? 1 : 0)} s`;

/**
 * The card before each scored level: its number, its one new idea and its rules.
 *
 * @param {{ level: object, levelCount: number, log?: object[], ready: boolean, waitingText?: string,
 *   error?: string | null, onRetry?: () => void, onBegin: () => void }} props `ready` is false
 *   while the level is being prepared or the play is still starting.
 */
export default function LevelIntroCard({
  level,
  previous = null,
  levelCount,
  log = [],
  ready,
  waitingText = 'Getting ready…',
  error = null,
  onRetry,
  onBegin,
}) {
  const buttonRef = useRef(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => buttonRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [level.levelNumber, error]);

  const idea = levelIdea(level.levelNumber);
  const line = IDEA_LINES[level.levelNumber] ?? '';
  const changes = levelChanges(previous, level);
  const first = level.levelNumber === 1;
  const habitat = habitatFor(level.levelNumber);
  const byNumber = new Map(log.map((e) => [e.levelNumber, e]));
  const statusOf = (n) => {
    const entry = byNumber.get(n);
    if (entry) return entry.passed ? 'passed' : 'missed';
    return n === level.levelNumber ? 'current' : 'todo';
  };
  return (
    <section className="la-card la-intro" aria-labelledby="la-intro-title">
      <div className="la-intro-plate">
        <span className="la-intro-num" aria-hidden="true">
          {level.levelNumber}
        </span>
        <div className="la-intro-where">
          <p className="la-eyebrow">
            Level {level.levelNumber} of {levelCount}
          </p>
          <p className="la-intro-habitat">
            <Icon name={habitat.icon} size={16} /> {habitat.name}
          </p>
        </div>
      </div>
      <h2 id="la-intro-title" className="la-card-title">
        {idea}
      </h2>
      <p className="la-card-line">{line}</p>
      {changes.length > 0 && (
        <p className="la-intro-changes">
          <b>Also changing:</b> {changes.join(' · ')}
        </p>
      )}
      <LevelTrail count={levelCount} statusOf={statusOf} compact />
      <ul className="la-rules" aria-label="This level">
        <li>
          <Icon name="leaf" size={16} /> {level.trialCount} creatures
        </li>
        <li>
          <Icon name="clock" size={16} /> {seconds(level.timeLimit)} each
        </li>
        <li>
          <Icon name="cross" size={16} /> {level.maxErrors}{' '}
          {level.maxErrors === 1 ? 'slip' : 'slips'} allowed
        </li>
      </ul>
      {first && (
        <p className="la-card-hint">
          Press <b>New</b> for a creature you haven&apos;t seen, <b>Seen</b> for an exact repeat,
          and <b>Lookalike</b> for a near-twin of an earlier one.
        </p>
      )}
      {error ? (
        <div className="la-card-error" role="alert">
          <p>{error}</p>
          {onRetry && (
            <button
              ref={buttonRef}
              type="button"
              className="la-btn la-btn-primary"
              data-la-action="retry-start"
              onClick={onRetry}
            >
              <Icon name="retry" size={18} /> Try again
            </button>
          )}
        </div>
      ) : (
        <button
          ref={buttonRef}
          type="button"
          className="la-btn la-btn-primary la-btn-big"
          data-la-action="begin-level"
          aria-disabled={ready ? undefined : 'true'}
          onClick={() => ready && onBegin()}
        >
          {ready ? (
            <>
              Begin level {level.levelNumber} <Icon name="arrow" size={18} />
            </>
          ) : (
            <span className="la-waiting">{waitingText}</span>
          )}
        </button>
      )}
    </section>
  );
}
