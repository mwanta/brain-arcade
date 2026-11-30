import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { publishState } from './devHooks.js';
import { explainMistake } from './rules.js';
import { summarizeRun } from './scoring.js';
import { useMissingPieceGame } from './useMissingPieceGame.js';
import Icon from './Icons.jsx';
import LevelCompleteCard, { formatPoints } from './LevelCompleteCard.jsx';
import LevelIntroCard from './LevelIntroCard.jsx';
import OptionTray from './OptionTray.jsx';
import Piece from './Piece.jsx';
import PuzzleBoard, { slideIntoSlot, useSlideGeometry } from './PuzzleBoard.jsx';
import RunSummary from './RunSummary.jsx';
import './missingPiece.css';

const FEATURE_WORDS = {
  shape: 'shape',
  count: 'number of shapes',
  size: 'size',
  shade: 'shade',
  rotation: 'direction',
};

const joinWords = (words) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

/** Practice hint: which features change, without saying how. */
function hintFor(puzzle) {
  const changing = puzzle.rules.filter((r) => r.kind !== 'constant').map((r) => r.attribute);
  return `Hint: watch the ${joinWords(changing.map((a) => FEATURE_WORDS[a] ?? a))}.`;
}

const OUTCOME = {
  correct: { icon: 'check', title: 'Correct' },
  wrong: { icon: 'cross', title: 'Not quite' },
  timeout: { icon: 'clock', title: 'Out of time' },
};

/** The answer after a miss (or a solved practice puzzle): why, and the button to go on. */
function FeedbackCard({ puzzle, result, mistake, practice, autoMs, onContinue }) {
  const buttonRef = useRef(null);
  const [autoFor] = useState(autoMs); // fixed at mount so the countdown line never restarts
  useEffect(() => focusOnFrame(buttonRef, { preventScroll: true }), []);
  const { outcome, choice } = result;
  const picked = outcome === 'wrong' ? puzzle.options[choice] : null;
  const answer = puzzle.options[puzzle.answerIndex];
  return (
    <div className={`mp-fb mp-fb--${outcome}`}>
      <p className="mp-fb-title">
        <span className="mp-fb-icon">
          <Icon name={OUTCOME[outcome].icon} size={18} />
        </span>
        {OUTCOME[outcome].title}
      </p>
      {outcome === 'wrong' && <p className="mp-fb-mistake">{mistake}</p>}
      {outcome === 'timeout' && (
        <p className="mp-fb-mistake">The right piece is now in the grid.</p>
      )}
      <div className="mp-fb-compare" aria-hidden="true">
        {picked && (
          <figure className="mp-fb-fig mp-fb-fig--wrong">
            <span className="mp-mini-cell">
              <Piece cell={picked} />
            </span>
            <figcaption>
              <Icon name="cross" size={14} /> Yours
            </figcaption>
          </figure>
        )}
        <figure className="mp-fb-fig mp-fb-fig--answer">
          <span className="mp-mini-cell">
            <Piece cell={answer} />
          </span>
          <figcaption>
            <Icon name="check" size={14} /> Answer
          </figcaption>
        </figure>
      </div>
      <p className="mp-fb-rule">
        <span className="mp-fb-rule-label">The rule</span>
        {puzzle.explanation}
      </p>
      <button
        ref={buttonRef}
        type="button"
        className="mp-primary mp-fb-next"
        data-mp-action="continue"
        onClick={onContinue}
      >
        {practice ? 'Next puzzle' : 'Continue'}
        <Icon name="arrow" size={18} />
      </button>
      {autoFor > 0 && (
        <span className="mp-fb-auto" style={{ '--mp-auto': `${autoFor}ms` }} aria-hidden="true" />
      )}
    </div>
  );
}

/** One dot per puzzle in the level: done (with its outcome), current, or still to come. */
function PuzzleDots({ count, results, current }) {
  return (
    <ol className="mp-dots" aria-label={`Puzzle ${Math.min(current + 1, count)} of ${count}`}>
      {Array.from({ length: count }, (_, i) => {
        const outcome = results[i]?.outcome;
        const status = outcome ?? (i === current ? 'current' : 'todo');
        return (
          <li key={i} className={`mp-dot mp-dot--${status}`} aria-hidden="true">
            {outcome && <Icon name={OUTCOME[outcome].icon} size={12} />}
          </li>
        );
      })}
    </ol>
  );
}

/** Words for the live region, so screen readers hear each phase and every result. */
function announce(state, practice, mistake) {
  const { phase, puzzle, level, feedback } = state;
  if (phase === 'puzzle' && puzzle) {
    const where = practice
      ? `Practice puzzle ${state.puzzleIndex + 1}.`
      : `Puzzle ${state.puzzleIndex + 1} of ${state.puzzles.length}.`;
    const time = practice ? '' : ` ${Math.round(level.timeLimit / 1000)} seconds.`;
    return `${where} Which piece completes the grid?${time}`;
  }
  if (phase === 'feedback' && feedback && puzzle) {
    const { outcome } = feedback.result;
    if (outcome === 'correct') {
      return practice
        ? `Correct. ${puzzle.explanation}`
        : `Correct. Plus ${state.lastPoints ?? 0} points.`;
    }
    if (outcome === 'wrong') {
      return `Not quite. ${mistake} ${puzzle.explanation}`;
    }
    return `Out of time. ${puzzle.explanation}`;
  }
  if (phase === 'levelDone') {
    const entry = state.log.at(-1);
    return entry?.passed ? `Level ${entry.levelNumber} complete.` : 'Out of mistakes. Level over.';
  }
  return '';
}

/**
 * True once two frames have been drawn since `key` last changed; false while `key` is null.
 * Work gated on it runs in its own task after those frames, so the frame that shows `key` and
 * the one after it stay small.
 */
function useTwoFramesSince(key) {
  const [done, setDone] = useState(null);
  useEffect(() => {
    if (key === null) return undefined;
    let frame = 0;
    let timer = 0;
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        timer = window.setTimeout(() => setDone(key), 0);
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [key]);
  return key !== null && done === key;
}

/** Focuses `ref` in the next animation frame, where the layout it needs is due anyway. */
function focusOnFrame(ref, options) {
  const frame = requestAnimationFrame(() => ref.current?.focus(options));
  return () => cancelAnimationFrame(frame);
}

// Scrolls the game to the top of the viewport if it does not fit where it is (phones scroll the
// navbar away). Reads layout, so it runs in an animation frame, never inside a commit.
function keepInView(root) {
  if (!root) return;
  const r = root.getBoundingClientRect();
  if (r.top < 0 || r.bottom > window.innerHeight + 1) root.scrollIntoView({ block: 'start' });
}

/**
 * A whole game of Missing Piece, scored or practice: HUD, time bar, grid and options, the
 * level cards and (scored) the run summary. Saving is the page's job, through the callbacks.
 *
 * @param {{
 *   levels: object[], runSeed: number, mode?: 'scored' | 'practice', practiceLevelIndex?: number,
 *   previousBest?: number | null, recorderStatus?: string, attemptsSaved?: number,
 *   onRetrySave?: () => void, onLevelLogged?: (entry: object) => void,
 *   onOver?: (state: object) => void, onPlayAgain?: () => void, playAgainDisabled?: boolean,
 *   onExit: () => void, statsHref?: string, sessionId?: number | null, playId?: number | null,
 * }} props `onLevelLogged` runs once per finished level and `onOver` once, at the end of a
 *   scored run (outcome 'failed', 'cleared' or 'quit').
 */
export default function MissingPieceGame({
  levels,
  runSeed,
  mode = 'scored',
  practiceLevelIndex = 0,
  previousBest = null,
  recorderStatus = 'idle',
  attemptsSaved = 0,
  onRetrySave,
  onLevelLogged,
  onOver,
  onPlayAgain,
  playAgainDisabled = false,
  onExit,
  statsHref = '/stats',
  sessionId = null,
  playId = null,
}) {
  const practice = mode === 'practice';
  const rootRef = useRef(null);
  const trayRef = useRef(null);
  const game = useMissingPieceGame({ levels, runSeed, mode, practiceLevelIndex, rootRef });
  const { state } = game;
  const { phase, puzzle, feedback, level } = state;

  useEffect(() => {
    publishState(state, { seed: runSeed, sessionId, playId });
  }, [state, runSeed, sessionId, playId]);
  useEffect(() => () => publishState(null), []);

  // Hand each finished level to the page once (a counter, so StrictMode re-runs add nothing).
  const loggedRef = useRef(0);
  useEffect(() => {
    while (loggedRef.current < state.log.length) {
      const entry = state.log[loggedRef.current];
      loggedRef.current += 1;
      onLevelLogged?.(entry);
    }
  }, [state.log, onLevelLogged]);

  const overRef = useRef(false);
  useEffect(() => {
    if (phase !== 'over' || overRef.current) return;
    overRef.current = true;
    onOver?.(state);
  }, [phase, state, onOver]);

  // A new puzzle: in the frame that first shows it, bring the game into view if it is not and
  // put focus on the options. Doing it there, not in the commit, avoids a forced layout.
  useLayoutEffect(() => {
    if (phase !== 'puzzle') return undefined;
    const frame = requestAnimationFrame(() => {
      keepInView(rootRef.current);
      trayRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [phase, puzzle]);

  // A resize during play (a phone turned, a window made smaller) can push the grid off-screen.
  const playing = phase === 'puzzle' || phase === 'feedback';
  useEffect(() => {
    if (!playing) return undefined;
    let frame = 0;
    const onResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => keepInView(rootRef.current));
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(frame);
    };
  }, [playing]);

  // A correct answer slides the chosen piece into the slot, from rects measured while the
  // puzzle was open, so the answer's commit reads no layout.
  const slideGeometry = useSlideGeometry(rootRef, phase === 'puzzle', puzzle);
  useLayoutEffect(() => {
    if (phase === 'feedback' && feedback?.result.outcome === 'correct') {
      slideIntoSlot(rootRef.current, feedback.result.choice, slideGeometry.current);
    }
  }, [phase, feedback, slideGeometry]);

  // Feedback is drawn in steps, so the frame that answers the player stays small. First: the
  // result pill, the slot and the chosen option. Two frames later (`settled`): the HUD, the
  // stopped time bar, the dimmed and locked options, the skip link. Then the card after a miss
  // (or a solved practice puzzle), which only fades in after 0.45 s anyway.
  const result = phase === 'feedback' ? (feedback?.result ?? null) : null;
  const showCard = Boolean(result) && (result.outcome !== 'correct' || practice);
  const settled = useTwoFramesSince(result ? feedback : null);
  const cardShown = useTwoFramesSince(settled && showCard ? feedback : null);
  // Until then the HUD and time bar keep drawing the state from before the answer.
  const beforeAnswer = useRef(state);
  useEffect(() => {
    if (!result || settled) beforeAnswer.current = state;
  });
  const view = result && !settled ? beforeAnswer.current : state;
  const mistake = useMemo(
    () => (result?.outcome === 'wrong' ? explainMistake(puzzle, result.choice) : null),
    [puzzle, result]
  );

  // "New personal best" toast, once per run, the first time a passed level beats the old best.
  const [toast, setToast] = useState(null);
  const toastShown = useRef(false);
  useEffect(() => {
    if (practice || phase !== 'levelDone' || toastShown.current) return;
    if (previousBest === null || previousBest === undefined) return;
    const entry = state.log.at(-1);
    if (entry?.passed && entry.levelNumber > previousBest) {
      toastShown.current = true;
      setToast(`New personal best: Level ${entry.levelNumber}`);
    }
  }, [practice, phase, state.log, previousBest]);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const [hint, setHint] = useState(null); // puzzle id whose hint is showing
  const live = announce(state, practice, mistake);

  const marks = useMemo(() => {
    if (phase !== 'feedback' || !feedback || !puzzle) return undefined;
    const { outcome, choice } = feedback.result;
    // Until `settled` only the chosen option is marked; then the rest dim.
    const m = settled ? Object.fromEntries(puzzle.options.map((_, i) => [i, 'dim'])) : {};
    if (outcome === 'correct') {
      m[choice] = 'taken';
    } else {
      if (settled) m[puzzle.answerIndex] = 'answer';
      if (choice !== null && choice !== undefined) m[choice] = 'wrong';
    }
    return m;
  }, [phase, feedback, puzzle, settled]);

  // Time bar. During a puzzle: one CSS animation, started where the clock already is and worked
  // out once (re-timing a running animation would make it jump). During feedback: frozen at the
  // time the answer took (once feedback has settled, see `view`).
  const timerRef = useRef(null); // { key, style }
  let timer = null;
  if (!practice && view.phase === 'puzzle' && view.puzzle && Number.isFinite(view.deadline)) {
    const key = `${view.puzzle.id}@${view.shownAt}`;
    if (timerRef.current?.key !== key) {
      const total = view.deadline - view.shownAt;
      const elapsed = Math.min(total, Math.max(0, performance.now() - view.shownAt));
      timerRef.current = {
        key,
        style: {
          '--mp-time': `${total}ms`,
          '--mp-start': `${-elapsed}ms`,
          '--mp-amber': `${Math.max(0, total - 5000) - elapsed}ms`,
          '--mp-steps': Math.max(1, Math.round(total / 1000)),
        },
      };
    }
    timer = { className: 'mp-timebar-fill', style: timerRef.current.style };
  } else if (!practice && view.phase === 'feedback' && view.feedback && level) {
    const left = Math.max(0, level.timeLimit - view.feedback.result.elapsedMs);
    timer = {
      className: `mp-timebar-fill mp-timebar-fill--stopped${left <= 5000 ? ' mp-timebar-fill--late' : ''}`,
      style: { transform: `scaleX(${left / level.timeLimit})` },
    };
  }

  if (phase === 'over') {
    return (
      <div ref={rootRef} className="mp-game mp-game--over" data-mp-phase="over" data-mp-mode={mode}>
        {state.outcome !== 'quit' && !practice && (
          <RunSummary
            levels={levels}
            log={state.log}
            summary={summarizeRun(state.log)}
            outcome={state.outcome}
            previousBest={previousBest}
            saveStatus={recorderStatus === 'idle' ? 'saving' : recorderStatus}
            onRetrySave={onRetrySave}
            onPlayAgain={onPlayAgain}
            playAgainDisabled={playAgainDisabled}
            statsHref={statsHref}
            onTutorial={onExit}
          />
        )}
      </div>
    );
  }

  const levelSave =
    recorderStatus === 'error' ? 'error' : attemptsSaved >= state.log.length ? 'saved' : 'saving';
  const misses = view.results.filter((r) => r.outcome !== 'correct').length;
  const sparesLeft = Math.max(0, (level?.maxErrors ?? 0) - misses);

  function quitGame() {
    game.quit();
    onExit();
  }

  return (
    <div
      ref={rootRef}
      className={`mp-game${practice ? ' mp-game--practice' : ''}`}
      data-mp-phase={phase}
      data-mp-mode={mode}
    >
      <div className="mp-hud">
        <p className="mp-hud-level">
          {practice ? (
            <>
              <span className="mp-hud-tag">Practice</span>
              <label className="mp-hud-select">
                <span className="mp-sr">Practice level</span>
                <select
                  value={state.levelIndex}
                  onChange={(e) => game.changeLevel(Number(e.target.value))}
                >
                  {levels.map((l, i) => (
                    <option key={l.levelNumber} value={i}>
                      Level {l.levelNumber}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            <>
              <span className="mp-hud-label">Level</span>
              <strong>{level.levelNumber}</strong>
              <span className="mp-hud-of">/{levels.length}</span>
            </>
          )}
        </p>
        {!practice && (
          <PuzzleDots
            count={view.puzzles.length || level.trialCount}
            results={view.results}
            current={view.phase === 'levelIntro' ? -1 : view.puzzleIndex}
          />
        )}
        {!practice && (
          <p className="mp-hud-misses">
            <span className="mp-hud-label" aria-hidden="true">
              Spare
            </span>
            <span className="mp-pips" aria-hidden="true">
              {Array.from({ length: level.maxErrors }, (_, i) => (
                <span key={i} className={`mp-pip${i < misses ? ' mp-pip--used' : ''}`} />
              ))}
            </span>
            <span className="mp-sr">
              {sparesLeft === 1 ? '1 spare mistake left' : `${sparesLeft} spare mistakes left`}
            </span>
          </p>
        )}
        {view.streak >= 3 && (
          <p className="mp-streak" key={view.streak}>
            <Icon name="flame" size={16} />
            {view.streak}
            <span className="mp-streak-words"> in a row</span>
          </p>
        )}
        {!practice && (
          <p className="mp-hud-points">
            <span className="mp-points-num" key={view.points}>
              {formatPoints(view.points)}
            </span>
            <span className="mp-hud-label">pts</span>
          </p>
        )}
        <button
          type="button"
          className="mp-quit"
          data-mp-action="back-to-tutorial"
          onClick={quitGame}
          aria-label={practice ? 'Leave practice' : 'Quit this run and go back to the tutorial'}
        >
          <Icon name="cross" size={16} />
          <span className="mp-quit-text">{practice ? 'Leave' : 'Quit'}</span>
        </button>
      </div>

      {timer && (
        <div className="mp-timebar" aria-hidden="true">
          <span key={puzzle.id} className={timer.className} style={timer.style} />
        </div>
      )}

      {playing && (
        <div className="mp-prompt">
          {phase === 'puzzle' && (
            <>
              <p className="mp-prompt-text">
                {practice && hint === puzzle.id
                  ? hintFor(puzzle)
                  : 'Which piece completes the grid?'}
              </p>
              {!practice && (
                <p className="mp-prompt-meta">
                  <Icon name="timer" size={16} />
                  {Math.round(level.timeLimit / 1000)} s
                </p>
              )}
              {practice && hint !== puzzle.id && (
                <button type="button" className="mp-link-button" onClick={() => setHint(puzzle.id)}>
                  <Icon name="bulb" size={16} /> Hint
                </button>
              )}
            </>
          )}
          {result && (
            <>
              <p className={`mp-pill mp-pill--${result.outcome}`} data-mp-feedback={result.outcome}>
                <Icon name={OUTCOME[result.outcome].icon} size={16} />
                {OUTCOME[result.outcome].title}
                {result.outcome === 'correct' && !practice && (
                  <span className="mp-pill-points">+{formatPoints(state.lastPoints)}</span>
                )}
              </p>
              {!showCard && settled && (
                <button
                  type="button"
                  className="mp-link-button mp-skip"
                  data-mp-action="continue"
                  onClick={game.proceed}
                >
                  Next <Icon name="arrow" size={16} />
                </button>
              )}
            </>
          )}
        </div>
      )}

      {phase === 'levelIntro' && (
        <div className="mp-stage mp-stage--card">
          <LevelIntroCard
            levels={levels}
            levelIndex={state.levelIndex}
            mode={mode}
            onBegin={game.beginLevel}
            onChangeLevel={game.changeLevel}
          />
        </div>
      )}

      {phase === 'levelDone' && (
        <div className="mp-stage mp-stage--card">
          <LevelCompleteCard
            entry={state.log.at(-1)}
            totalLevels={levels.at(-1).levelNumber}
            levelPoints={state.log.at(-1).points ?? 0}
            saveStatus={levelSave}
            onRetrySave={onRetrySave}
            onContinue={game.proceed}
          />
        </div>
      )}

      {playing && puzzle && (
        <div className="mp-stage" data-count={puzzle.options.length} key={puzzle.id}>
          <div className="mp-board-wrap">
            <PuzzleBoard
              puzzle={puzzle}
              reveal={result ? (result.outcome === 'correct' ? 'correct' : 'answer') : null}
            />
          </div>
          <div
            className={`mp-side${cardShown ? ` mp-side--card mp-side--card-${result.outcome}` : ''}`}
          >
            <OptionTray
              trayRef={trayRef}
              options={puzzle.options}
              onPick={game.answer}
              locked={view.phase !== 'puzzle'}
              marks={marks}
              covered={cardShown}
            />
            {cardShown && (
              <FeedbackCard
                puzzle={puzzle}
                result={result}
                mistake={mistake}
                practice={practice}
                autoMs={practice ? 0 : Math.max(0, feedback.until - performance.now())}
                onContinue={game.proceed}
              />
            )}
          </div>
        </div>
      )}

      <p className="mp-sr" aria-live="polite" aria-atomic="true">
        {live}
      </p>
      {toast && (
        <p className="mp-toast" role="status">
          <Icon name="star" size={18} />
          {toast}
        </p>
      )}
    </div>
  );
}
