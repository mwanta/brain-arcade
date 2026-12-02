import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AnswerBar from './AnswerBar.jsx';
import { HabitatChip, habitatStyle } from './Habitats.jsx';
import Hud from './Hud.jsx';
import Icon from './Icons.jsx';
import LevelDoneCard from './LevelDoneCard.jsx';
import LevelIntroCard, { levelIdea } from './LevelIntroCard.jsx';
import ReviewCard, { comparisonFor } from './ReviewCard.jsx';
import RunSummary from './RunSummary.jsx';
import Stage, { Stamp, specimenNumber } from './Stage.jsx';
import { describe } from './creatures.js';
import { publishState } from './devHooks.js';
import {
  canBegin,
  canPause,
  currentItem,
  currentLevel,
  findItem,
  levelStats,
  runStats,
  upcomingItem,
  windowMs,
} from './gameMachine.js';
import { useLookalikesGame } from './useLookalikesGame.js';
import './lookalikes.css';

const STAGE_PHASES = new Set(['showing', 'ack']);
const LEVEL_PHASES = new Set(['showing', 'ack', 'gap', 'review', 'paused']);
const ANSWER_LIVE_PHASES = new Set(['showing', 'ack', 'gap']);
const STAMP_WORDS = { new: 'Logged', seen: 'Seen it', lookalike: 'Lookalike caught' };
const FAILED_TEXT = 'Level missed. The rest still count toward your memory reading';

/** Words for the one polite live region. */
function announcement(state, item) {
  const { phase, feedback } = state;
  if (phase === 'ack' && feedback?.correct) {
    return `${STAMP_WORDS[feedback.response]}, ${specimenNumber(item?.index ?? 0)}.`;
  }
  if (phase === 'review' && feedback) {
    const words = feedback.timedOut ? 'Out of time.' : 'Not quite.';
    // The slip that misses the level says so, once.
    const justFailed =
      state.mode === 'play' && state.slips === (state.levels[state.levelIndex]?.maxErrors ?? 0) + 1;
    return justFailed ? `${words} ${FAILED_TEXT}.` : words;
  }
  if (phase === 'paused') return 'Paused. The creature is hidden and the clock is stopped.';
  if (phase === 'levelDone') {
    const entry = state.log.at(-1);
    if (entry)
      return entry.passed
        ? `Level ${entry.levelNumber} cleared.`
        : `Level ${entry.levelNumber} missed.`;
  }
  return '';
}

/** While the shell is open: the page behind cannot scroll and the site nav is inert. */
function useShellOpen() {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('la-shell-open');
    const nav = document.querySelector('header.navbar');
    nav?.setAttribute('inert', '');
    return () => {
      root.classList.remove('la-shell-open');
      nav?.removeAttribute('inert');
    };
  }, []);
}

/**
 * A hidden, inert copy of the review card, stamps and banner, drawn once while the first intro
 * card is up. The first slip of a run then finds the fonts and layout caches warm, instead of
 * paying for them inside a level. Removed two frames later.
 */
function WarmUp({ items, onDone }) {
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(onDone);
    });
    return () => cancelAnimationFrame(frame);
  }, [onDone]);
  const [earlier, later] = items;
  const lure = { ...later, type: 'lure', ref: earlier.index, expected: 'lookalike' };
  return (
    <div className="la-warm" aria-hidden="true" inert="">
      <ReviewCard
        item={lure}
        earlier={earlier}
        feedback={{ response: 'seen', expected: 'lookalike', correct: false, timedOut: false }}
        armed
        onContinue={() => {}}
        warm
      />
      <Stamp response="new" warm />
      <Stamp response="seen" warm />
      <Stamp response="lookalike" warm />
      <div className="la-banner">{FAILED_TEXT}</div>
    </div>
  );
}

function PauseCard({ onResume, onQuit }) {
  const ref = useRef(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => ref.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <section className="la-card la-pause" aria-labelledby="la-pause-title">
      <div className="la-done-badge" aria-hidden="true">
        <Icon name="pause" size={28} />
      </div>
      <h2 id="la-pause-title" className="la-card-title">
        Paused
      </h2>
      <p className="la-card-line">The creature is hidden and the clock is stopped.</p>
      <div className="la-card-actions">
        <button
          ref={ref}
          type="button"
          className="la-btn la-btn-primary la-btn-big"
          data-la-action="resume"
          onClick={onResume}
        >
          <Icon name="play" size={18} /> Resume
        </button>
        <button type="button" className="la-btn" onClick={onQuit}>
          <Icon name="quit" size={18} /> Quit
        </button>
      </div>
      <p className="la-muted la-small">
        Press <kbd>Esc</kbd> to resume.
      </p>
    </section>
  );
}

/**
 * The full-screen Lookalikes shell (HUD, paper stage, answer bar and every card) for a scored
 * run, practice or the tutorial. Saving is the page's job, through the callbacks.
 *
 * Mode-specific pieces come in as props: `renderIntro(game)` replaces the level intro card,
 * `renderOver(game)` the run summary, `coach(game)` adds the tutorial's coach panel and
 * `hud(game)` overrides the HUD fields and `announce(game)` the live region's words (null keeps the
 * default). The tutorial also passes `pair(game)` (an earlier creature to show beside the current
 * one, with the parts to ring) and `spotlight(game)` (the answer button to point at).
 */
export default function LookalikesGame({
  mode = 'play',
  levels = [],
  runSeed = 1,
  tutorialItems = [],
  // scored run wiring
  startStatus = 'ready',
  startError = null,
  onRetryStart,
  onLevelDone,
  levelSaveStatus,
  runSaveStatus = 'idle',
  onRetrySave,
  memoryAge = { state: 'waiting', data: null },
  onRetryMemoryAge,
  previousBest = null,
  onPlayAgain,
  playAgainDisabled = false,
  onPractice,
  onQuit,
  sessionId = null,
  playId = null,
  profileKey = 'me',
  // other modes
  renderIntro,
  renderOver,
  coach,
  hud,
  announce,
  pair,
  spotlight,
  reviewContinueLabel,
  reviewAction = 'continue',
}) {
  useShellOpen();
  const game = useLookalikesGame({ mode, levels, runSeed, items: tutorialItems });
  const { state } = game;
  const { phase, feedback } = state;
  const level = currentLevel(state);
  const item = currentItem(state);
  const upcoming = upcomingItem(state);
  const answersRef = useRef(null);
  const [warmed, setWarmed] = useState(false);
  const markWarmed = useCallback(() => setWarmed(true), []);
  const warmItems =
    !warmed && phase === 'levelIntro' && mode !== 'tutorial'
      ? (mode === 'play' ? state.streams[state.levelIndex] : null)?.slice(0, 2)
      : null;

  // Test hook (dev and VITE_LA_TEST_HOOKS builds only).
  useEffect(() => {
    publishState(state, { playId, sessionId, runSeed });
  }, [state, playId, sessionId, runSeed]);
  useEffect(() => () => publishState(null), []);

  // Hand each finished level to the page once (a counter, so StrictMode re-runs add nothing).
  const loggedRef = useRef(0);
  useEffect(() => {
    while (loggedRef.current < state.log.length) {
      const entry = state.log[loggedRef.current];
      loggedRef.current += 1;
      const final = !entry.passed || entry.levelIndex >= state.levels.length - 1;
      onLevelDone?.(entry, { final });
    }
  }, [state.log, state.levels.length, onLevelDone]);

  // Each new creature: focus goes to the answer bar, unless it is already there.
  const itemKey = item?.key ?? null;
  useEffect(() => {
    if (phase !== 'showing') return undefined;
    const frame = requestAnimationFrame(() => {
      const bar = answersRef.current;
      if (bar && !bar.contains(document.activeElement)) bar.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [phase, itemKey]);

  const description = useMemo(() => (item ? describe(item.creature) : ''), [item]);

  const earlier = useMemo(() => {
    if (phase !== 'review' || !item) return null;
    return comparisonFor(item, state.items.slice(0, state.index), (i) => findItem(state, i));
  }, [phase, item, state]);

  // Slips of this kind of creature so far in the level, this one included (for the review tip).
  const sameTypeSlips = useMemo(() => {
    if (phase !== 'review' || !item || mode === 'tutorial') return 0;
    return state.answers.reduce((n, answer, i) => {
      const it = state.items[i];
      return it && it.type === item.type && answer.response !== it.expected ? n + 1 : n;
    }, 0);
  }, [phase, item, mode, state.answers, state.items]);

  const doneEntry = phase === 'levelDone' ? state.log.at(-1) : null;
  const doneStats = useMemo(
    () => (doneEntry ? levelStats(doneEntry.items, doneEntry.answers) : null),
    [doneEntry]
  );
  const summaryStats = useMemo(
    () => (phase === 'over' && mode === 'play' ? runStats(state.log) : null),
    [phase, mode, state.log]
  );

  const quit = useCallback(() => onQuit?.(), [onQuit]);

  // ---- HUD ----------------------------------------------------------------------------------
  const count =
    mode === 'practice'
      ? null
      : state.items.length || state.streams?.[state.levelIndex]?.length || level?.trialCount || 0;
  const itemNo = item
    ? item.index
    : phase === 'levelDone'
      ? (state.log.at(-1)?.answers.length ?? 0)
      : 0;
  const over = phase === 'over';
  const hudProps = {
    title:
      mode === 'play'
        ? over
          ? 'Lookalikes'
          : `Level ${level?.levelNumber ?? ''}`
        : mode === 'practice'
          ? 'Practice'
          : 'Tutorial',
    subtitle: mode === 'play' ? (over ? 'Run complete' : levelIdea(level?.levelNumber)) : undefined,
    progress:
      mode === 'play' && phase !== 'over'
        ? { done: itemNo, total: count, label: 'Creature' }
        : null,
    slips: state.slips,
    maxErrors: mode === 'play' && phase !== 'over' ? (level?.maxErrors ?? null) : null,
    practice: null,
    paused: phase === 'paused',
    canPause: canPause(state),
    onPause: mode === 'tutorial' || over ? undefined : game.pause,
    onResume: game.resume,
    onQuit: quit,
    ...(hud ? hud(game) : {}),
  };

  // ---- the stage ----------------------------------------------------------------------------
  const win = windowMs(state);
  let timerState = 'off';
  if (win && LEVEL_PHASES.has(phase)) {
    if (phase === 'showing') timerState = 'running';
    else if (phase === 'paused') timerState = state.pausedFrom === 'showing' ? 'paused' : 'frozen';
    else if (phase === 'ack' || phase === 'review') timerState = 'frozen';
  }
  const label = item
    ? count
      ? `Creature ${item.index} of ${count}`
      : `Creature ${item.index}`
    : '';
  const stamp = phase === 'ack' && feedback?.correct ? feedback.response : null;
  const banner =
    mode === 'play' && state.failed && LEVEL_PHASES.has(phase) ? (
      <div className="la-banner">
        <Icon name="flag" size={16} />
        <span>{FAILED_TEXT}</span>
      </div>
    ) : null;
  const corner =
    item && STAGE_PHASES.has(phase) ? (
      <span className="la-specimen">
        <span className="la-specimen-word">Specimen</span> {specimenNumber(item.index)}
      </span>
    ) : null;
  const habitatLevel = mode === 'tutorial' ? null : (level?.levelNumber ?? null);
  const tag =
    item && STAGE_PHASES.has(phase) && habitatLevel ? (
      <HabitatChip levelNumber={habitatLevel} />
    ) : null;

  // ---- the card on top, if any ---------------------------------------------------------------
  let overlay = null;
  if (phase === 'levelIntro') {
    if (renderIntro) overlay = renderIntro(game);
    else if (level) {
      const buildError =
        state.buildError?.levelIndex === state.levelIndex ? state.buildError : null;
      overlay = (
        <LevelIntroCard
          level={level}
          previous={state.levels[state.levelIndex - 1] ?? null}
          levelCount={state.levels.length}
          log={state.log}
          ready={canBegin(state) && startStatus === 'ready'}
          waitingText={startStatus === 'starting' ? 'Starting your run…' : 'Preparing creatures…'}
          error={
            startStatus === 'error'
              ? `Couldn't start the run: ${startError?.message || startError || 'network error'}`
              : buildError
                ? "Couldn't prepare this level's creatures."
                : null
          }
          onRetry={startStatus === 'error' ? onRetryStart : game.retryBuild}
          onBegin={game.begin}
        />
      );
    }
  } else if (phase === 'review' && item && feedback) {
    overlay = (
      <ReviewCard
        item={item}
        earlier={earlier}
        feedback={feedback}
        armed={state.armed}
        sameTypeSlips={sameTypeSlips}
        onContinue={game.proceed}
        action={reviewAction}
        continueLabel={reviewContinueLabel ?? (mode === 'practice' ? 'Next creature' : 'Continue')}
      />
    );
  } else if (phase === 'paused') {
    overlay = <PauseCard onResume={game.resume} onQuit={quit} />;
  } else if (phase === 'levelDone' && doneEntry && doneStats) {
    overlay = (
      <LevelDoneCard
        entry={doneEntry}
        stats={doneStats}
        isLast={doneEntry.levelIndex >= state.levels.length - 1}
        log={state.log}
        levelCount={state.levels.length}
        saveStatus={levelSaveStatus ? levelSaveStatus(doneEntry) : 'idle'}
        onRetrySave={onRetrySave}
        onNext={game.nextLevel}
        onSeeResults={game.seeResults}
      />
    );
  } else if (phase === 'over') {
    if (renderOver) overlay = renderOver(game);
    else if (summaryStats) {
      overlay = (
        <RunSummary
          log={state.log}
          levelCount={state.levels.length}
          stats={summaryStats}
          previousBest={previousBest}
          saveStatus={runSaveStatus}
          onRetrySave={onRetrySave}
          memoryAge={memoryAge}
          onRetryMemoryAge={onRetryMemoryAge}
          onPlayAgain={onPlayAgain}
          playAgainDisabled={playAgainDisabled}
          onPractice={onPractice}
          profileKey={profileKey}
        />
      );
    }
  }

  const answersInert = !ANSWER_LIVE_PHASES.has(phase);
  const picked = feedback && (phase === 'ack' || phase === 'review') ? feedback : null;
  const coachNode = coach ? coach(game) : null;

  return (
    <div
      className={`la-game${state.failed && LEVEL_PHASES.has(phase) ? ' is-failed' : ''}${coachNode ? ' has-coach' : ''}`}
      data-la-phase={phase}
      data-la-mode={mode}
      style={habitatStyle(habitatLevel)}
    >
      <Hud {...hudProps} />
      {coachNode && <div className="la-coach-area">{coachNode}</div>}
      <div className="la-main">
        <Stage
          current={item}
          upcoming={upcoming}
          visible={STAGE_PHASES.has(phase)}
          label={label}
          describedBy="la-creature-desc"
          stamp={stamp}
          timerMs={win}
          timerState={timerState}
          banner={banner}
          corner={corner}
          tag={tag}
          pair={pair ? pair(game) : null}
          paused={phase === 'paused'}
          hold={phase === 'review'}
        />
        {overlay && <div className={`la-overlay la-overlay--${phase}`}>{overlay}</div>}
        {warmItems?.length === 2 && <WarmUp items={warmItems} onDone={markWarmed} />}
      </div>
      <AnswerBar
        ref={answersRef}
        onAnswer={game.answer}
        live={phase === 'showing'}
        picked={picked}
        describedBy={phase === 'showing' ? 'la-creature-desc' : undefined}
        inert={answersInert}
        spotlight={phase === 'showing' && spotlight ? spotlight(game) : null}
      />
      <p id="la-creature-desc" className="la-sr-only">
        {STAGE_PHASES.has(phase) ? description : ''}
      </p>
      <div className="la-sr-only" aria-live="polite" aria-atomic="true">
        {(announce ? announce(game) : null) ?? announcement(state, item)}
      </div>
    </div>
  );
}
