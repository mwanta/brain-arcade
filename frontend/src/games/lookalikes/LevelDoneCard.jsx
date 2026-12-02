import { useEffect, useRef } from 'react';
import { HabitatChip, LevelTrail, Seal } from './Habitats.jsx';
import { BIN_WORDS } from './Hud.jsx';
import Icon from './Icons.jsx';

const SAVE = {
  idle: ['clock', 'Waiting to save'],
  saving: ['clock', 'Saving your answers…'],
  saved: ['check', 'Saved to your stats'],
  error: ['cross', "Couldn't save your answers"],
};

/** The save status line, with Retry after an error. */
export function SaveStatus({ status, onRetry, savedText }) {
  const [icon, text] = SAVE[status] ?? SAVE.idle;
  return (
    <div className={`la-save la-save--${status}`} data-la-save-status={status} role="status">
      <Icon name={icon} size={16} />
      <span>{status === 'saved' && savedText ? savedText : text}</span>
      {status === 'error' && onRetry && (
        <button
          type="button"
          className="la-btn la-btn-small"
          data-la-action="retry-save"
          onClick={onRetry}
        >
          <Icon name="retry" size={16} /> Retry
        </button>
      )}
    </div>
  );
}

/** Lookalikes caught per closeness bin, as small labelled bars. */
export function BinBars({ bins, caption = 'Lookalikes caught' }) {
  if (!bins.length) return null;
  return (
    <div className="la-bins">
      <p className="la-bins-caption">{caption}</p>
      <ul className="la-bins-list">
        {bins.map((b) => (
          <li key={b.bin} className="la-bin">
            <span className="la-bin-name">{BIN_WORDS[b.bin] ?? `Bin ${b.bin}`}</span>
            <span className="la-bin-track" aria-hidden="true">
              <span
                className="la-bin-fill"
                style={{ transform: `scaleX(${b.total ? b.caught / b.total : 0})` }}
              />
            </span>
            <span className="la-bin-value">
              {b.caught}
              <span className="la-muted"> of {b.total}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function headline(entry, isLast) {
  if (!entry.passed) return `Level ${entry.levelNumber} missed`;
  if (isLast) return 'All levels cleared!';
  return `Level ${entry.levelNumber} cleared`;
}

function cheer(entry, stats) {
  const spare = entry.maxErrors - entry.slips;
  if (!entry.passed) {
    return `${entry.slips} slips this time, ${entry.maxErrors} are allowed. Every answer still counts toward your memory reading.`;
  }
  if (entry.slips === 0) return 'Not a single slip. Sharp eyes!';
  if (stats.lureByBin.every((b) => b.caught === b.total)) {
    return `Every lookalike caught, with ${spare} ${spare === 1 ? 'slip' : 'slips'} to spare.`;
  }
  return spare === 0
    ? 'Cleared on the last slip. Nicely held.'
    : `Cleared with ${spare} ${spare === 1 ? 'slip' : 'slips'} to spare.`;
}

/**
 * The card after each scored level: pass or miss, a few numbers, the save status, and the way on.
 *
 * @param {{ entry: object, stats: object, isLast: boolean, log?: object[], levelCount?: number,
 *   saveStatus: string,
 *   onRetrySave: () => void, onNext: () => void, onSeeResults: () => void }} props
 */
export default function LevelDoneCard({
  entry,
  stats,
  isLast,
  log = [],
  levelCount = 10,
  saveStatus,
  onRetrySave,
  onNext,
  onSeeResults,
}) {
  const buttonRef = useRef(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => buttonRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [entry.levelNumber]);

  const ends = !entry.passed || isLast;
  const seconds = stats.meanRtMs === null ? '–' : `${(stats.meanRtMs / 1000).toFixed(2)} s`;
  const byNumber = new Map(log.map((e) => [e.levelNumber, e]));
  const statusOf = (n) => {
    const e = byNumber.get(n);
    if (e) return e.passed ? 'passed' : 'missed';
    return !ends && n === entry.levelNumber + 1 ? 'current' : 'todo';
  };
  return (
    <section
      className={`la-card la-done ${entry.passed ? 'is-passed' : 'is-missed'}`}
      aria-labelledby="la-done-title"
    >
      <div className="la-done-head">
        <div className="la-done-medal">
          {entry.passed && (
            <span className="la-sparks" aria-hidden="true">
              {Array.from({ length: 10 }, (_, i) => (
                <span key={i} className="la-spark" style={{ '--a': `${i * 36}deg`, '--i': i }} />
              ))}
            </span>
          )}
          <span className="la-done-burst" aria-hidden="true" />
          <Seal tone={entry.passed ? 'good' : 'warm'}>
            <Icon name={entry.passed ? (isLast ? 'star' : 'check') : 'flag'} size={32} />
          </Seal>
        </div>
        <p className="la-eyebrow">Level {entry.levelNumber}</p>
        <h2 id="la-done-title" className="la-card-title">
          {headline(entry, isLast)}
        </h2>
        <p className="la-card-line">{cheer(entry, stats)}</p>
      </div>
      <div className="la-done-body">
        <dl className="la-done-stats">
          <div>
            <dt>Right</dt>
            <dd>
              {stats.right}
              <span className="la-muted"> / {stats.total}</span>
            </dd>
          </div>
          <div>
            <dt>Slips</dt>
            <dd>
              {entry.slips}
              <span className="la-muted la-dd-note"> {entry.maxErrors} allowed</span>
            </dd>
          </div>
          <div>
            <dt>Avg. answer</dt>
            <dd>{seconds}</dd>
          </div>
        </dl>
        <BinBars bins={stats.lureByBin} />
        <div className="la-done-trail">
          <LevelTrail count={levelCount} statusOf={statusOf} compact />
          {!ends && (
            <p className="la-done-next" data-la-unlock={entry.passed ? 'true' : undefined}>
              {entry.passed && <Icon name="star" size={16} />}
              {entry.passed ? 'Next habitat unlocked' : 'Next up'}{' '}
              <HabitatChip levelNumber={entry.levelNumber + 1} />
            </p>
          )}
        </div>
        <SaveStatus status={saveStatus} onRetry={onRetrySave} />
        <button
          ref={buttonRef}
          type="button"
          className="la-btn la-btn-primary la-btn-big"
          data-la-action={ends ? 'see-results' : 'next-level'}
          onClick={ends ? onSeeResults : onNext}
        >
          {ends ? 'See results' : `Next: level ${entry.levelNumber + 1}`}
          <Icon name="arrow" size={18} />
        </button>
      </div>
    </section>
  );
}
