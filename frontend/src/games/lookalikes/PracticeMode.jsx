import { useEffect, useMemo, useRef } from 'react';
import { habitatFor, habitatStyle } from './Habitats.jsx';
import { HudButton } from './Hud.jsx';
import Icon from './Icons.jsx';
import { levelIdea } from './LevelIntroCard.jsx';
import LookalikesGame from './LookalikesGame.jsx';
import { canBegin, currentLevel } from './gameMachine.js';
import './lookalikes.css';

/** The practice intro: pick a level (up to best + 1), then start. */
function PracticePicker({ game, levels, note }) {
  const { state } = game;
  const ready = canBegin(state);
  const startRef = useRef(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => startRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <section className="la-card la-picker" aria-labelledby="la-picker-title">
      <p className="la-eyebrow">Practice</p>
      <h2 id="la-picker-title" className="la-card-title">
        Train your eye
      </h2>
      <p className="la-card-line">
        Untimed, with feedback after every answer. Lookalikes get closer after two right in a row
        and easier after a miss. Nothing is saved.
      </p>
      {note && (
        <p className="la-card-hint" role="note">
          <Icon name="info" size={16} /> {note}
        </p>
      )}
      <ul className="la-picker-levels" aria-label="Practice level">
        {levels.map((level, i) => (
          <li key={level.levelNumber}>
            <button
              type="button"
              className="la-picker-level"
              aria-pressed={i === state.levelIndex}
              style={habitatStyle(level.levelNumber)}
              onClick={() => game.chooseLevel(i)}
            >
              <b>
                <Icon name={habitatFor(level.levelNumber).icon} size={15} /> Level{' '}
                {level.levelNumber}
              </b>
              <span>{levelIdea(level.levelNumber)}</span>
            </button>
          </li>
        ))}
      </ul>
      <button
        ref={startRef}
        type="button"
        className="la-btn la-btn-primary la-btn-big"
        data-la-action="begin-level"
        aria-disabled={ready ? undefined : 'true'}
        onClick={() => ready && game.begin()}
      >
        {ready ? (
          <>
            Start practice <Icon name="arrow" size={18} />
          </>
        ) : (
          <span className="la-waiting">Preparing creatures…</span>
        )}
      </button>
    </section>
  );
}

/** A stand-in shell while the best score (and so the offered levels) is loading. */
function LoadingShell({ onQuit }) {
  return (
    <div className="la-game" data-la-phase="levelIntro" data-la-mode="practice">
      <header className="la-hud">
        <div className="la-hud-where">
          <p className="la-hud-title">Practice</p>
        </div>
        <div className="la-hud-actions">
          <HudButton icon="quit" label="Quit" action="quit" onClick={onQuit} />
        </div>
      </header>
      <div className="la-main">
        <div className="la-overlay">
          <section className="la-card" aria-busy="true">
            <p className="la-eyebrow">Practice</p>
            <p className="la-card-line">
              <span className="la-waiting">Loading your levels…</span>
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

/**
 * Untimed practice: levels up to the best score + 1 (level 1 with a note if the best score
 * could not be loaded), the lure bin adapting to the answers, nothing saved.
 *
 * @param {{ levels: object[], best: { state: 'loading' | 'ready' | 'error', value: number | null },
 *   runSeed: number, onQuit: () => void }} props
 */
export default function PracticeMode({ levels, best, runSeed, onQuit }) {
  const offered = useMemo(() => {
    if (best.state !== 'ready') return levels.slice(0, 1);
    return levels.slice(0, Math.min(levels.length, Math.max(0, best.value ?? 0) + 1));
  }, [levels, best.state, best.value]);
  const note =
    best.state === 'error'
      ? "Your best score couldn't be loaded, so practice offers level 1 for now."
      : offered.length < levels.length
        ? `Clear level ${offered.length} in a full run to unlock level ${offered.length + 1} here.`
        : null;

  if (best.state === 'loading') return <LoadingShell onQuit={onQuit} />;

  return (
    <LookalikesGame
      key={offered.length}
      mode="practice"
      levels={offered}
      runSeed={runSeed}
      onQuit={onQuit}
      renderIntro={(game) => <PracticePicker game={game} levels={offered} note={note} />}
      hud={(game) => {
        const level = currentLevel(game.state);
        const inLevel = game.state.phase !== 'levelIntro';
        return {
          title: 'Practice',
          subtitle: level
            ? `Level ${level.levelNumber}: ${levelIdea(level.levelNumber)} · untimed`
            : 'Untimed',
          progress: null,
          maxErrors: null,
          practice: inLevel
            ? {
                bin: game.state.targetBin,
                right: game.state.practiceCorrect,
                total: game.state.practiceTotal,
              }
            : null,
          extra: inLevel ? (
            <HudButton
              icon="menu"
              label="Levels"
              action="practice-levels"
              onClick={game.practiceMenu}
            />
          ) : null,
        };
      }}
      reviewContinueLabel="Next creature"
    />
  );
}
