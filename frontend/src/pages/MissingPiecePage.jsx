import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { getGame, listGames } from '../api/catalogApi.js';
import { finishGamePlay, recordLevelAttempt, startGamePlay } from '../api/gamePlaysApi.js';
import { createCheckIn, endSession, startSession } from '../api/sessionsApi.js';
import { getGameSummaries } from '../api/statsApi.js';
import ErrorMessage from '../components/ErrorMessage.jsx';
import SessionCheckIn from '../components/SessionCheckIn.jsx';
import { EMPTY_CHECK_IN, toCheckIn } from '../components/checkIn.js';
import { createPlayRecorder } from '../games/drift/playRecorder.js';
import Icon from '../games/missing-piece/Icons.jsx';
import MissingPieceGame from '../games/missing-piece/MissingPieceGame.jsx';
import MissingPieceTutorial from '../games/missing-piece/MissingPieceTutorial.jsx';
import PracticeMode from '../games/missing-piece/PracticeMode.jsx';
import { GAME_NAME, prepareLevels } from '../games/missing-piece/settings.js';
import '../games/missing-piece/missingPiece.css';

const API = { startSession, startGamePlay, recordLevelAttempt, finishGamePlay, endSession };

// A random 31-bit seed, so the puzzles differ from run to run.
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;

/** The player's best Missing Piece score, or nothing if it could not be loaded. */
function BestChip({ best }) {
  if (best.state !== 'ready') return null;
  return (
    <p className="mp-best-chip">
      <Icon name="star" size={16} />
      <span className="mp-best-chip-label">Your best</span>
      <strong>{best.plays > 0 ? `Level ${best.score}` : 'No runs yet'}</strong>
    </p>
  );
}

// One page for /missing-piece (tutorial), /missing-piece/play (a scored run) and
// /missing-piece/practice. It is a single route so a run in progress, and the session it belongs
// to, survive moving between them.
export default function MissingPiecePage({ playerId }) {
  const navigate = useNavigate();
  const sub = useLocation()
    .pathname.replace(/^\/missing-piece\/?/, '')
    .replace(/\/$/, '');
  const [loaded, setLoaded] = useState({ state: 'loading' });
  const [best, setBest] = useState({ state: 'loading', score: null, plays: 0 });
  // { recorder, seed, run, playId, attemptsSaved, previousBest } while a run is on.
  const [playing, setPlaying] = useState(null);
  const [recorderStatus, setRecorderStatus] = useState('idle');
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState(null);
  const [checkIn, setCheckIn] = useState(EMPTY_CHECK_IN); // saved when a session opens

  const recorderRef = useRef(null);
  const startingRef = useRef(false);
  const runRef = useRef(0);
  const mounted = useRef(false);
  // The open session of this sitting. Every run played here (Play again included) is a play in
  // this one session. It ends when the player leaves /missing-piece/play or closes the page.
  const sessionRef = useRef(null);

  // Ends the session, best effort. `keepalive` lets the request outlive a closing page.
  function endSitting({ keepalive = false } = {}) {
    const sid = sessionRef.current;
    if (sid === null) return;
    sessionRef.current = null;
    API.endSession(sid, keepalive ? { keepalive: true } : undefined).catch(() => {});
  }

  useEffect(() => {
    mounted.current = true;
    const onPageHide = () => endSitting({ keepalive: true });
    window.addEventListener('pagehide', onPageHide);
    return () => {
      mounted.current = false;
      window.removeEventListener('pagehide', onPageHide);
      endSitting();
    };
  }, []);

  // Leaving /missing-piece/play (the browser's back button, say) ends the sitting.
  useEffect(() => {
    if (playing && sub !== 'play') {
      endSitting();
      setPlaying(null);
    }
  }, [playing, sub]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const games = await listGames();
        const entry = games.find((g) => g.name === GAME_NAME);
        if (!entry) throw new Error('The Missing Piece game is not in the database.');
        const game = await getGame(entry.game_id);
        const levels = prepareLevels(game);
        if (!cancelled) setLoaded({ state: 'ready', game, levels });
      } catch (error) {
        if (!cancelled) setLoaded({ state: 'error', error });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const gameId = loaded.game?.game_id ?? null;

  // The personal best for the chip and the end-of-run comparison. Hidden if it fails to load.
  const loadBest = useCallback(async () => {
    if (gameId === null) return;
    try {
      const rows = await getGameSummaries(playerId, { game_id: gameId });
      const row = rows.find((r) => r.game_id === gameId);
      if (mounted.current) {
        setBest({ state: 'ready', score: row?.best_score ?? 0, plays: row?.plays ?? 0 });
      }
    } catch {
      if (mounted.current) setBest({ state: 'hidden', score: null, plays: 0 });
    }
  }, [playerId, gameId]);

  useEffect(() => {
    loadBest();
  }, [loadBest]);

  // Follow the current recorder's save status; refresh the best once a run is saved.
  const recorder = playing?.recorder ?? null;
  useEffect(() => {
    if (!recorder) return undefined;
    setRecorderStatus(recorder.status);
    return recorder.subscribe(setRecorderStatus);
  }, [recorder]);
  useEffect(() => {
    if (recorderStatus === 'saved') loadBest();
  }, [recorderStatus, loadBest]);

  // The API for one run's recorder: the real calls, plus a count of attempts the server has
  // accepted (for the level card's save status) and the play id (for the test hooks).
  function runApi(run, onPlay) {
    return {
      ...API,
      startGamePlay: async (...args) => {
        const play = await API.startGamePlay(...args);
        onPlay(play.play_id);
        return play;
      },
      recordLevelAttempt: async (...args) => {
        const saved = await API.recordLevelAttempt(...args);
        if (mounted.current) {
          setPlaying((p) =>
            p && p.run === run ? { ...p, attemptsSaved: p.attemptsSaved + 1 } : p
          );
        }
        return saved;
      },
    };
  }

  // Starts a play in the sitting's session, opening the session first if there is none. If the
  // session turns out to have ended already (409), opens a new one once.
  async function beginPlay(run) {
    for (let attempt = 0; ; attempt++) {
      const opened = sessionRef.current === null;
      if (opened) sessionRef.current = (await API.startSession(playerId)).session_id;
      let playId = null;
      const rec = createPlayRecorder(
        runApi(run, (id) => {
          playId = id;
        }),
        { playerId, gameId, sessionId: sessionRef.current }
      );
      try {
        // A new session gets the check-in, if the player answered any of it.
        const answers = opened && toCheckIn(checkIn);
        if (answers) await createCheckIn(sessionRef.current, answers);
        await rec.begin();
        return { recorder: rec, playId };
      } catch (error) {
        if (opened) {
          endSitting(); // a session that never got a play
        } else if (error.status === 409 && attempt === 0) {
          sessionRef.current = null;
          continue;
        }
        throw error;
      }
    }
  }

  // Shows a new run: a new play in this sitting's session.
  async function startNewGame() {
    if (startingRef.current) return;
    startingRef.current = true;
    setStarting(true);
    setStartError(null);
    const run = ++runRef.current;
    let begun;
    try {
      begun = await beginPlay(run);
    } catch (error) {
      startingRef.current = false;
      if (mounted.current) {
        setStartError(error);
        setStarting(false);
      }
      return;
    }
    startingRef.current = false;
    if (!mounted.current) {
      endSitting();
      return;
    }
    recorderRef.current = begun.recorder;
    setStarting(false);
    setPlaying({
      recorder: begun.recorder,
      seed: randomSeed(),
      run,
      playId: begun.playId,
      attemptsSaved: 0,
      previousBest: best.state === 'ready' ? best.score : null,
    });
    navigate('/missing-piece/play', { replace: sub === 'play' }); // "Play again" stays put
  }

  function back() {
    endSitting();
    setPlaying(null);
    navigate('/missing-piece');
  }

  const handleLevelLogged = useCallback((entry) => {
    recorderRef.current?.record(entry.attempt);
  }, []);

  // A quit leaves the play unfinished, so it stays out of the stats.
  const handleOver = useCallback((state) => {
    if (state.outcome !== 'quit') recorderRef.current?.finish();
  }, []);

  const retrySave = useCallback(() => {
    recorderRef.current?.retry();
  }, []);

  if (loaded.state === 'loading') {
    return (
      <p className="mp-loading" role="status">
        Loading Missing Piece…
      </p>
    );
  }
  if (loaded.state === 'error') {
    return (
      <section className="mp-page">
        <h1>Missing Piece</h1>
        <ErrorMessage error={loaded.error} />
        <p>
          If this mentions a missing game or level setting, the database may need rebuilding with
          ./scripts/db_rebuild.sh.
        </p>
      </section>
    );
  }

  // Anything else goes to /missing-piece. A refresh of /play has no run to show, so it goes
  // there too.
  if (sub !== '' && sub !== 'play' && sub !== 'practice') {
    return <Navigate to="/missing-piece" replace />;
  }
  if (sub === 'play' && !playing) return <Navigate to="/missing-piece" replace />;

  const { levels } = loaded;

  if (sub === 'play') {
    return (
      <section className="mp-page mp-page--play">
        <h1 className="mp-sr">Missing Piece</h1>
        <ErrorMessage error={startError} />
        <MissingPieceGame
          key={playing.run}
          levels={levels}
          runSeed={playing.seed}
          mode="scored"
          previousBest={playing.previousBest}
          recorderStatus={recorderStatus}
          attemptsSaved={playing.attemptsSaved}
          onRetrySave={retrySave}
          onLevelLogged={handleLevelLogged}
          onOver={handleOver}
          onPlayAgain={startNewGame}
          playAgainDisabled={starting}
          onExit={back}
          statsHref={`/stats?game_id=${gameId}`}
          sessionId={sessionRef.current}
          playId={playing.playId}
        />
      </section>
    );
  }

  if (sub === 'practice') {
    return (
      <section className="mp-page mp-page--play">
        <h1 className="mp-sr">Missing Piece practice</h1>
        <PracticeMode
          levels={levels}
          startLevelIndex={best.state === 'ready' ? best.score : 0}
          onExit={() => navigate('/missing-piece')}
        />
      </section>
    );
  }

  return (
    <section className="mp-page">
      <header className="mp-page-header">
        <div>
          <p className="eyebrow-dark">Logical reasoning</p>
          <h1 className="mp-page-title">Missing Piece</h1>
          <p className="mp-lede">
            Every grid follows hidden rules. Work out what changes along the rows, then pick the
            piece that completes the grid.
          </p>
        </div>
        <BestChip best={best} />
      </header>
      <ErrorMessage error={startError} />
      <div className="mp-home">
        <MissingPieceTutorial />
        <aside className="mp-start" aria-labelledby="mp-start-title">
          <h2 id="mp-start-title" className="mp-start-title">
            Ready to play?
          </h2>
          <ul className="mp-facts">
            <li>
              <Icon name="sparkle" size={16} />
              {levels.length} levels, {levels[0].trialCount} puzzles each
            </li>
            <li>
              <Icon name="cross" size={16} />
              {levels[0].maxErrors === 1
                ? 'One mistake allowed per level'
                : `${levels[0].maxErrors} mistakes allowed per level`}
            </li>
            <li>
              <Icon name="star" size={16} />
              Your score is the highest level you pass
            </li>
          </ul>
          <p className="mp-time-note">
            <Icon name="timer" size={16} />
            <span>
              Each puzzle is timed, and the time limit is part of the test. Practice is untimed and
              nothing is saved.
            </span>
          </p>
          <SessionCheckIn value={checkIn} onChange={setCheckIn} disabled={starting} />
          <div className="mp-start-actions">
            <button
              type="button"
              className="mp-primary"
              data-mp-action="start"
              onClick={startNewGame}
              disabled={starting}
            >
              {starting ? 'Starting…' : startError ? 'Try again' : 'Start game'}
            </button>
            <button
              type="button"
              className="mp-secondary"
              data-mp-action="practice"
              onClick={() => navigate('/missing-piece/practice')}
            >
              Practice
            </button>
          </div>
        </aside>
      </div>
    </section>
  );
}
