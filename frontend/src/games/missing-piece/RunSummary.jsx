import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icons.jsx';
import { SaveStatus, formatPoints, formatSeconds } from './LevelCompleteCard.jsx';

// summarizeRun reports accuracy as a 0–1 share.
const percent = (share) => `${Math.round((share ?? 0) * 100)}%`;

function bestLine(score, previousBest) {
  if (previousBest === null || previousBest === undefined) return null;
  if (score > previousBest) {
    return previousBest > 0
      ? `New personal best! Your previous best was Level ${previousBest}.`
      : 'New personal best! This is your first score on the board.';
  }
  if (score === previousBest) {
    return score > 0 ? `You matched your personal best of Level ${score}.` : null;
  }
  const gap = previousBest - score;
  return `Your personal best is Level ${previousBest}, ${gap} ${gap === 1 ? 'level' : 'levels'} higher.`;
}

/** The 10-dot level map: passed, failed, or not reached. */
function LevelMap({ levels, log }) {
  const byNumber = new Map(log.map((entry) => [entry.levelNumber, entry]));
  return (
    <ol className="mp-map" aria-label="Levels">
      {levels.map((l) => {
        const entry = byNumber.get(l.levelNumber);
        const status = entry ? (entry.passed ? 'passed' : 'failed') : 'locked';
        const words = { passed: 'passed', failed: 'not passed', locked: 'not reached' }[status];
        return (
          <li key={l.levelNumber} className={`mp-map-dot mp-map-dot--${status}`}>
            <span className="mp-map-mark" aria-hidden="true">
              {status === 'passed' && <Icon name="check" size={14} />}
              {status === 'failed' && <Icon name="cross" size={14} />}
            </span>
            <span className="mp-map-num" aria-hidden="true">
              {l.levelNumber}
            </span>
            <span className="mp-sr">
              Level {l.levelNumber}: {words}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * The end of a scored run: the saved score (highest level passed), the level map, the run's
 * numbers, the personal-best comparison, the save status and the ways on.
 */
export default function RunSummary({
  levels,
  log,
  summary,
  outcome,
  previousBest,
  saveStatus,
  onRetrySave,
  onPlayAgain,
  playAgainDisabled,
  statsHref,
  onTutorial,
}) {
  const headingRef = useRef(null);
  // Focus in the summary's first frame rather than in the commit, which would force a layout.
  useEffect(() => {
    const frame = requestAnimationFrame(() => headingRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);

  const score = summary.highestPassed ?? 0;
  const best = bestLine(score, previousBest);
  const isNewBest = previousBest !== null && previousBest !== undefined && score > previousBest;

  return (
    <div className="mp-card mp-summary">
      <p className="eyebrow-dark">
        {outcome === 'cleared' ? 'Every level cleared' : 'Run complete'}
      </p>
      <h2 ref={headingRef} tabIndex={-1} className="mp-summary-score">
        <span className="mp-summary-label">Your score</span>
        <span className="mp-summary-level">Level {score}</span>
      </h2>
      <p className="mp-summary-note">
        Highest level passed. This is the score saved to your stats.
      </p>
      {best && (
        <p className={`mp-best-line${isNewBest ? ' mp-best-line--new' : ''}`}>
          <Icon name={isNewBest ? 'star' : 'flame'} size={18} />
          {best}
        </p>
      )}
      <LevelMap levels={levels} log={log} />
      <dl className="mp-stats mp-stats--four">
        <div>
          <dt>Accuracy</dt>
          <dd>{percent(summary.accuracy)}</dd>
        </div>
        <div>
          <dt>Avg correct time</dt>
          <dd>{formatSeconds(summary.avgCorrectMs)}</dd>
        </div>
        <div>
          <dt>Best streak</dt>
          <dd>{summary.bestStreak ?? 0}</dd>
        </div>
        <div>
          <dt>Points</dt>
          <dd>{formatPoints(summary.points)}</dd>
        </div>
      </dl>
      <SaveStatus status={saveStatus} onRetry={onRetrySave} />
      <div className="mp-actions">
        <button
          type="button"
          className="mp-primary"
          data-mp-action="play-again"
          onClick={onPlayAgain}
          disabled={playAgainDisabled}
        >
          Play again
        </button>
        <Link className="mp-secondary" data-mp-action="view-stats" to={statsHref}>
          View my stats
        </Link>
        <button
          type="button"
          className="mp-secondary"
          data-mp-action="back-to-tutorial"
          onClick={onTutorial}
        >
          Tutorial
        </button>
      </div>
    </div>
  );
}
