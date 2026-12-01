import { useEffect, useRef, useState } from 'react';
import {
  PATTERN_LENGTH,
  levelForLength,
  makeAttempt,
  makeSequence,
  readRules,
  startRun,
  tap,
  timeLimitFor,
} from './logic.js';
import TileGrid from './TileGrid.jsx';

const LEAD_IN_MS = 800;
const LIT_MS = 600;
const GAP_MS = 250;
const FLASH_MS = 220;
const PAUSE_MS = 900;

// Plays an endless game: each round lights the pattern so far plus one new
// tile, and the player taps it back, until a wrong tile or running out of time.
// The catalog's levels are only milestones for saved stats: reaching one is
// reported with onLevelEnd(attempt). The end is reported with onGameEnd({ best }),
// where best is the longest pattern tapped back.
export default function MatrixBoard({ levels, onLevelEnd, onGameEnd }) {
  const rules = levels.map(readRules);
  const [sequence] = useState(() =>
    makeSequence(PATTERN_LENGTH, crypto.getRandomValues(new Uint32Array(1))[0])
  );
  const [run, setRun] = useState(startRun);
  const [round, setRound] = useState(0); // bumps to start the next round
  const [phase, setPhase] = useState('watch');
  const [message, setMessage] = useState(null);
  const [lit, setLit] = useState(null);
  const [wrong, setWrong] = useState(null);
  const [timeLeft, setTimeLeft] = useState(rules[0].timeLimit);
  const recallStart = useRef(0);
  const level = useRef({ startedAt: new Date().toISOString(), ms: 0 });
  const timers = useRef([]);
  const runRef = useRef(run);
  runRef.current = run;

  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Light the first `length` tiles of the pattern, one at a time.
  useEffect(() => {
    const shown = [];
    let at = LEAD_IN_MS;
    sequence.slice(0, runRef.current.length).forEach((cell) => {
      shown.push(setTimeout(() => setLit(cell), at));
      shown.push(setTimeout(() => setLit(null), at + LIT_MS));
      at += LIT_MS + GAP_MS;
    });
    shown.push(
      setTimeout(() => {
        recallStart.current = performance.now();
        setTimeLeft(timeLimitFor(rules, runRef.current.length));
        setMessage(null);
        setPhase('recall');
      }, at)
    );
    return () => shown.forEach(clearTimeout);
  }, [round, sequence]);

  // Adds this round's tapping time to the level it belongs to.
  function stopRecall() {
    const length = runRef.current.length;
    level.current.ms += Math.min(
      performance.now() - recallStart.current,
      timeLimitFor(rules, length)
    );
  }

  function saveLevel(index, passed, errors) {
    onLevelEnd(
      makeAttempt(levels[index], {
        passed,
        startedAt: level.current.startedAt,
        durationMs: level.current.ms,
        errors,
      })
    );
    level.current = { startedAt: new Date().toISOString(), ms: 0 };
  }

  function gameOver(text) {
    const { length } = runRef.current;
    stopRecall();
    const index = levelForLength(rules, length);
    if (index !== -1) saveLevel(index, false, 1);
    setPhase('over');
    setMessage(text);
    later(() => onGameEnd({ best: length - 1 }), 1400);
  }

  useEffect(() => {
    if (phase !== 'recall') return undefined;
    const id = setInterval(() => {
      const left =
        timeLimitFor(rules, runRef.current.length) - (performance.now() - recallStart.current);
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
    const { run: next, outcome } = tap(run, sequence, cell);
    if (outcome === 'lost') {
      flash(setWrong, cell, FLASH_MS * 2);
      gameOver('Wrong tile. Game over');
      return;
    }
    flash(setLit, cell, FLASH_MS);
    if (outcome === 'correct') {
      setRun(next);
      return;
    }
    // Round done: save a level if this round was its milestone, then add a tile.
    stopRecall();
    const index = levelForLength(rules, run.length);
    if (index !== -1 && rules[index].sequenceLength === run.length) saveLevel(index, true, 0);
    runRef.current = next;
    setRun(next);
    setMessage('Correct! One more tile…');
    setPhase('watch');
    later(() => setRound((n) => n + 1), PAUSE_MS - LEAD_IN_MS / 2);
  }

  const status =
    message ??
    (phase === 'watch' ? 'Watch the pattern…' : `Your turn: tap ${run.step + 1} of ${run.length}`);

  return (
    <div className="sr-round">
      <div className="sr-status">
        <span>Round {run.length}</span>
        <span>Score {run.length - 1}</span>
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
