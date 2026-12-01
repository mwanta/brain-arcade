import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { LevelTrail, Seal } from './Habitats.jsx';
import Icon from './Icons.jsx';
import { BinBars, SaveStatus } from './LevelDoneCard.jsx';
import MemoryAgePanel from './MemoryAgePanel.jsx';

/** The trail of levels: cleared, missed, or not reached. */
export function LevelMap({ log, levelCount }) {
  const byNumber = new Map(log.map((e) => [e.levelNumber, e]));
  const statusOf = (n) => {
    const entry = byNumber.get(n);
    return entry ? (entry.passed ? 'passed' : 'missed') : 'todo';
  };
  return <LevelTrail count={levelCount} statusOf={statusOf} />;
}

function Tile({ label, value, of }) {
  return (
    <div className="la-tile">
      <dt>{label}</dt>
      <dd>
        {value}
        {of !== undefined && <span className="la-muted"> / {of}</span>}
      </dd>
    </div>
  );
}

/**
 * The end of a scored run: level reached, the level map, what was caught, the memory-age
 * reading, the save status and the ways on.
 *
 * @param {{ log: object[], levelCount: number, stats: object, previousBest: number | null,
 *   saveStatus: string, onRetrySave: () => void, memoryAge: { state, data },
 *   onRetryMemoryAge: () => void, onPlayAgain: () => void, playAgainDisabled: boolean,
 *   onPractice: () => void, statsHref?: string }} props
 */
export default function RunSummary({
  log,
  levelCount,
  stats,
  previousBest,
  saveStatus,
  onRetrySave,
  memoryAge,
  onRetryMemoryAge,
  onPlayAgain,
  playAgainDisabled,
  onPractice,
  statsHref = '/stats',
}) {
  const headingRef = useRef(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, []);

  const reached = log.at(-1)?.levelNumber ?? 0;
  const cleared = stats.levelsPassed === levelCount;
  const best = stats.highestPassed;
  const newBest = previousBest !== null && best > previousBest;
  const lure = stats.byType.lure;
  const repeat = stats.byType.repeat;
  const fresh = stats.byType.new;
  const seconds = stats.meanRtMs === null ? '–' : `${(stats.meanRtMs / 1000).toFixed(2)} s`;
  const playAgainWhy =
    saveStatus === 'error'
      ? 'Retry the save first'
      : saveStatus !== 'saved'
        ? 'Saving your run…'
        : null;

  return (
    <section className="la-summary" aria-labelledby="la-summary-title">
      <header className="la-summary-hero">
        <Seal tone={cleared ? 'good' : 'ink'}>
          <Icon name={cleared ? 'star' : 'flag'} size={32} />
        </Seal>
        <p className="la-eyebrow">Field trip complete</p>
        <h2 id="la-summary-title" className="la-summary-title" ref={headingRef} tabIndex={-1}>
          {cleared ? 'Every level cleared!' : `You reached level ${reached}`}
        </h2>
        <p className="la-summary-score">
          <span className="la-summary-big">{best}</span>
          <span className="la-summary-of">
            {best === 1 ? 'level' : 'levels'} cleared of {levelCount}
          </span>
          {newBest && (
            <span className="la-chip la-chip--best">
              <Icon name="star" size={14} /> New best
            </span>
          )}
          {!newBest && previousBest !== null && previousBest > 0 && (
            <span className="la-chip">Best: level {Math.max(previousBest, best)}</span>
          )}
        </p>
        <LevelMap log={log} levelCount={levelCount} />
        <div className="la-summary-actions">
          <button
            type="button"
            className="la-btn la-btn-primary la-btn-big"
            data-la-action="play-again"
            aria-disabled={playAgainDisabled ? 'true' : undefined}
            aria-describedby={playAgainWhy ? 'la-play-again-why' : undefined}
            onClick={() => !playAgainDisabled && onPlayAgain()}
          >
            <Icon name="loop" size={18} /> Play again
          </button>
          <button type="button" className="la-btn" data-la-action="practice" onClick={onPractice}>
            <Icon name="leaf" size={18} /> Practice
          </button>
          <Link className="la-btn" to={statsHref}>
            <Icon name="chart" size={18} /> View my stats
          </Link>
          {playAgainDisabled && playAgainWhy && (
            <p id="la-play-again-why" className="la-muted la-small">
              {playAgainWhy}
            </p>
          )}
        </div>
      </header>

      <div className="la-summary-grid">
        <div className="la-summary-col">
          <dl className="la-tiles">
            <Tile label="New creatures logged" value={fresh.right} of={fresh.total} />
            <Tile label="Repeats spotted" value={repeat.right} of={repeat.total} />
            <Tile label="Lookalikes caught" value={lure.right} of={lure.total} />
            <Tile label="Avg. answer" value={seconds} />
          </dl>
          <BinBars bins={stats.lureByBin} caption="Lookalikes caught, by how alike they were" />
          <SaveStatus
            status={saveStatus}
            onRetry={onRetrySave}
            savedText="Run saved to your stats"
          />
        </div>
        <MemoryAgePanel state={memoryAge.state} data={memoryAge.data} onRetry={onRetryMemoryAge} />
      </div>
    </section>
  );
}
