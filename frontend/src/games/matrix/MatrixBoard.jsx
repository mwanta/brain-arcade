import { useEffect, useRef, useState } from 'react';
import { makeAttempt, makeSequence, readRules, tap } from './logic.js';
import TileGrid from './TileGrid.jsx';

const LEAD_IN_MS = 800;
const FLASH_MS = 220;
const PAUSE_MS = 1300;

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

// Plays a game. Each level makes a new pattern of sequence_length tiles and
// grows it: round 1 lights its first tile, round 2 the first two, and so on.
// After each round the player taps the round's tiles back within time_limit.
// Tapping back the full pattern passes the level. Tiles stay lit for flash_ms.
// Each finished level is reported with onLevelEnd(attempt). The game ends with
// onGameEnd({ won, levelsPassed }) after the last level, a wrong tile or
// running out of time.
export default function MatrixBoard({ levels, onLevelEnd, onGameEnd }) {
  const rules = levels.map(readRules);
  const [levelIndex, setLevelIndex] = useState(0);
  const [sequence, setSequence] = useState(() => makeSequence(rules[0].sequenceLength, newSeed()));
  const [round, setRound] = useState(1); // how many tiles this round shows
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState('watch');
  const [message, setMessage] = useState(null);
  const [lit, setLit] = useState(null);
  const [wrong, setWrong] = useState(null);
  const [timeLeft, setTimeLeft] = useState(rules[0].timeLimit);
  const recallStart = useRef(0);
  const startedAt = useRef(new Date().toISOString());
  const levelMs = useRef(0); // tapping time over the level's rounds
  const timers = useRef([]);

  const level = rules[levelIndex];
  const shown = sequence.slice(0, round);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Show the level's pattern, one tile at a time, then hand over to the player.
  useEffect(() => {
    const shown = [];
    const gap = Math.round(level.flashMs * 0.4);
    let at = LEAD_IN_MS;
    sequence.slice(0, round).forEach((cell) => {
      shown.push(setTimeout(() => setLit(cell), at));
      shown.push(setTimeout(() => setLit(null), at + level.flashMs));
      at += level.flashMs + gap;
    });
    shown.push(
      setTimeout(() => {
        recallStart.current = performance.now();
        setTimeLeft(level.timeLimit);
        setMessage(null);
        setPhase('recall');
      }, at)
    );
    return () => shown.forEach(clearTimeout);
  }, [sequence, round]);

  // Adds this round's tapping time to the level's.
  function stopRecall() {
    levelMs.current += Math.min(performance.now() - recallStart.current, level.timeLimit);
  }

  function finishLevel(passed, errors) {
    stopRecall();
    onLevelEnd(
      makeAttempt(levels[levelIndex], {
        passed,
        startedAt: startedAt.current,
        durationMs: levelMs.current,
        errors,
      })
    );
  }

  function gameOver(text) {
    finishLevel(false, 1);
    setPhase('over');
    setMessage(text);
    later(() => onGameEnd({ won: false, levelsPassed: levelIndex }), 1400);
  }

  useEffect(() => {
    if (phase !== 'recall') return undefined;
    const id = setInterval(() => {
      const left = level.timeLimit - (performance.now() - recallStart.current);
      setTimeLeft(Math.max(0, left));
      if (left <= 0) {
        clearInterval(id);
        gameOver("Time's up");
      }
    }, 100);
    return () => clearInterval(id);
  }, [phase]);

  function flash(setter, cell, ms) {
    setter(cell);
    later(() => setter((current) => (current === cell ? null : current)), ms);
  }

  function onTap(cell) {
    if (phase !== 'recall') return;
    const result = tap(step, shown, cell);
    if (result.outcome === 'lost') {
      flash(setWrong, cell, FLASH_MS * 2);
      gameOver('Wrong tile. Game over');
      return;
    }
    flash(setLit, cell, FLASH_MS);
    setStep(result.step);
    if (result.outcome === 'correct') return;

    if (round < sequence.length) {
      // Round done: replay the pattern so far with one more tile.
      stopRecall();
      setPhase('watch');
      setMessage('Correct! One more tile…');
      later(
        () => {
          setStep(0);
          setRound(round + 1);
        },
        PAUSE_MS - LEAD_IN_MS / 2
      );
      return;
    }
    finishLevel(true, 0);
    const passed = levelIndex + 1;
    if (passed === levels.length) {
      setPhase('over');
      setMessage(`All ${levels.length} levels passed!`);
      later(() => onGameEnd({ won: true, levelsPassed: passed }), 1600);
      return;
    }
    // Flow straight into the next level with a new pattern.
    setPhase('watch');
    setMessage(`Level ${passed} passed!`);
    later(
      () => {
        setLevelIndex(passed);
        setStep(0);
        setRound(1);
        startedAt.current = new Date().toISOString();
        levelMs.current = 0;
        setSequence(makeSequence(rules[passed].sequenceLength, newSeed()));
      },
      PAUSE_MS - LEAD_IN_MS / 2
    );
  }

  const status =
    message ??
    (phase === 'watch' ? 'Watch the pattern…' : `Your turn: tap ${step + 1} of ${round}`);

  return (
    <div className="sr-round">
      <div className="sr-status">
        <span>
          Level {levelIndex + 1} / {levels.length}
        </span>
        <span>
          Tiles {round} / {sequence.length}
        </span>
        <span>{phase === 'recall' ? `${(timeLeft / 1000).toFixed(1)}s` : ''}</span>
      </div>
      <p className="sr-message" role="status" aria-live="polite">
        {status}
      </p>
      <TileGrid
        lit={lit}
        wrong={wrong}
        active={phase === 'recall'}
        onTap={onTap}
        label="3 by 3 memory board"
      />
    </div>
  );
}
