import { useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import GoalsPanel from './GoalsPanel.jsx';
import { LevelTrail, Seal } from './Habitats.jsx';
import Icon from './Icons.jsx';
import { BinBars, SaveStatus } from './LevelDoneCard.jsx';
import MemoryAgePanel from './MemoryAgePanel.jsx';
import {
  BIN_WORDS,
  bestDetailScore,
  closestCaught,
  closestFromServer,
  nextGoal,
  readGoals,
  recordRun,
} from './goals.js';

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
 *   onPractice: () => void, statsHref?: string, profileKey?: string }} props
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
  profileKey = 'me',
}) {
  const headingRef = useRef(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, []);

  // Secondary goals. What this browser remembered is read once, before this run is added to it.
  const runClosest = useMemo(() => closestCaught(stats.lureByBin), [stats.lureByBin]);
  const before = useMemo(() => readGoals(profileKey), [profileKey]);
  const goal = useMemo(() => nextGoal(log, runClosest), [log, runClosest]);
  const recorded = useRef(null);
  useEffect(() => {
    if (recorded.current) return;
    recorded.current = recordRun(profileKey, { closestBin: runClosest, goalText: goal.text });
  }, [profileKey, runClosest, goal.text]);
  const known = [runClosest, before.closestBin, closestFromServer(memoryAge.data)].filter(
    (b) => b !== null
  );
  const closestEver = known.length ? Math.min(...known) : null;
  const improvedClosest =
    runClosest !== null && (before.closestBin === null || runClosest < before.closestBin);
  const detail = bestDetailScore(memoryAge.data);

  const reached = log.at(-1)?.levelNumber ?? 0;
  const cleared = stats.levelsPassed === levelCount;
  const best = stats.highestPassed;
  const newBest = previousBest !== null && best > previousBest;
  const lure = stats.byType.lure;
  const repeat = stats.byType.repeat;
  const fresh = stats.byType.new;
  const seconds = stats.meanRtMs === null ? '–' : `${(stats.meanRtMs / 1000).toFixed(2)} s`;
  const firstMark = !newBest && (previousBest === null || previousBest === 0) && best > 0;
  const personalBest = newBest || firstMark || (improvedClosest && before.closestBin !== null);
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
        {personalBest && (
          <div className="la-pb" role="status" data-la-personal-best>
            <span className="la-pb-ring" aria-hidden="true" />
            <span className="la-pb-star" aria-hidden="true">
              <Icon name="star" size={18} />
            </span>
            <span className="la-pb-text">
              <b>
                {newBest
                  ? 'New personal best'
                  : firstMark
                    ? 'First mark on your trail'
                    : 'New personal best'}
              </b>
              <span>
                {newBest
                  ? `Level ${best}, your highest yet.`
                  : firstMark
                    ? `Level ${best} is now your mark to beat.`
                    : `Closest lookalike caught so far: ${BIN_WORDS[runClosest].toLowerCase()}.`}
              </span>
            </span>
          </div>
        )}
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
          <GoalsPanel
            compact
            detail={detail}
            closestBin={closestEver}
            goalText={goal.text}
            loading={memoryAge.state === 'waiting' || memoryAge.state === 'loading'}
          />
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
