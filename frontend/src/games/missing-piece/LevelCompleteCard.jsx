import { useEffect, useRef } from 'react';
import Icon from './Icons.jsx';

export const formatSeconds = (ms) =>
  ms === null || ms === undefined || !Number.isFinite(ms) ? '–' : `${(ms / 1000).toFixed(1)} s`;

// One formatter for every call: toLocaleString builds a new one each time.
const POINTS_FORMAT = new Intl.NumberFormat('en-US');
export const formatPoints = (n) => POINTS_FORMAT.format(Math.round(n ?? 0));

const OUTCOME_ICON = { correct: 'check', wrong: 'cross', timeout: 'clock' };
const OUTCOME_TEXT = { correct: 'correct', wrong: 'wrong', timeout: 'out of time' };

const SAVE = {
  idle: ['clock', 'Waiting to save'],
  saving: ['clock', 'Saving…'],
  saved: ['check', 'Saved to your stats'],
  error: ['cross', "Couldn't save your results"],
};

/** The recorder's save status, with Retry after a failure. */
export function SaveStatus({ status, onRetry }) {
  const [icon, text] = SAVE[status] ?? SAVE.idle;
  return (
    <p className={`mp-save mp-save--${status}`} data-mp-save-status={status} role="status">
      <Icon name={icon} size={16} />
      <span>{text}</span>
      {status === 'error' && onRetry && (
        <button
          type="button"
          className="mp-link-button"
          data-mp-action="retry-save"
          onClick={onRetry}
        >
          Retry
        </button>
      )}
    </p>
  );
}

/**
 * The card after a scored level: how it went, the save status, and the way on (the next level,
 * or the results after a failed or final level).
 */
export default function LevelCompleteCard({
  entry,
  totalLevels,
  levelPoints,
  saveStatus,
  onRetrySave,
  onContinue,
}) {
  const buttonRef = useRef(null);
  // Focus in the card's first frame rather than in the commit, which would force a layout.
  useEffect(() => {
    const frame = requestAnimationFrame(() => buttonRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);

  const { results, passed, levelNumber } = entry;
  const correct = results.filter((r) => r.outcome === 'correct');
  const avg = correct.length
    ? correct.reduce((sum, r) => sum + r.elapsedMs, 0) / correct.length
    : null;
  const last = levelNumber >= totalLevels;
  const next = passed && !last;
  const misses = results.length - correct.length;

  return (
    <div className={`mp-card mp-done ${passed ? 'mp-done--passed' : 'mp-done--failed'}`}>
      <span className="mp-done-badge" aria-hidden="true">
        <Icon name={passed ? 'check' : 'cross'} size={30} />
      </span>
      <h2 className="mp-card-title">
        {passed
          ? last
            ? 'All levels cleared!'
            : `Level ${levelNumber} complete`
          : 'Out of mistakes'}
      </h2>
      <p className="mp-card-lede">
        {passed
          ? last
            ? 'You solved every level. Outstanding reasoning.'
            : 'Nicely reasoned. The next level adds to the challenge.'
          : `Level ${levelNumber} ends after ${misses} ${misses === 1 ? 'miss' : 'misses'}. Your highest level passed is your score.`}
      </p>
      <ol className="mp-result-row" aria-label="Puzzles in this level">
        {results.map((r, i) => (
          <li key={r.puzzleId ?? i} className={`mp-result mp-result--${r.outcome}`}>
            <Icon name={OUTCOME_ICON[r.outcome]} size={16} />
            <span className="mp-sr">
              Puzzle {i + 1}: {OUTCOME_TEXT[r.outcome]}
            </span>
          </li>
        ))}
      </ol>
      <dl className="mp-stats">
        <div>
          <dt>Correct</dt>
          <dd>
            {correct.length}/{results.length}
          </dd>
        </div>
        <div>
          <dt>Avg time</dt>
          <dd>{formatSeconds(avg)}</dd>
        </div>
        <div>
          <dt>Points</dt>
          <dd>+{formatPoints(levelPoints)}</dd>
        </div>
      </dl>
      <SaveStatus status={saveStatus} onRetry={onRetrySave} />
      <button
        ref={buttonRef}
        type="button"
        className="mp-primary"
        data-mp-action={next ? 'next-level' : 'see-results'}
        onClick={onContinue}
      >
        {next ? 'Next level' : 'See results'}
        <Icon name="arrow" size={18} />
      </button>
    </div>
  );
}
