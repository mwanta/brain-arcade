import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { getGame, listGames } from '../api/catalogApi.js';
import ErrorMessage from '../components/ErrorMessage.jsx';
import { QuickMatchRun } from '../games/quick-match/gameRun.js';
import '../games/quick-match/quickMatch.css';
import MatrixBoard from '../games/matrix/MatrixBoard.jsx';
import MatrixTutorial from '../games/matrix/MatrixTutorial.jsx';
import { GAME_NAME, prepareLevels } from '../games/matrix/logic.js';
import '../games/matrix/matrix.css';

const BASE = '/games/matrix';

// One page for the how-to-play screen (BASE) and the game (BASE/play), like Drift.
// Saving reuses Quick Match's run: one session and game play per game, and one
// level attempt per level reached (see MatrixBoard).
export default function MatrixPage({ playerId }) {
  const navigate = useNavigate();
  const sub = useLocation()
    .pathname.slice(BASE.length)
    .replace(/^\/|\/$/g, '');
  const [game, setGame] = useState(null);
  const [error, setError] = useState(null);
  const [phase, setPhase] = useState('starting'); // starting | playing | finishing | complete
  const [gameKey, setGameKey] = useState(0);
  const [result, setResult] = useState({ won: false, levelsPassed: 0 });
  const run = useRef(null);
  const saves = useRef(Promise.resolve());

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const entry = (await listGames()).find((item) => item.name === GAME_NAME);
        if (!entry) throw new Error(`${GAME_NAME} is missing from the game catalog.`);
        const detail = await getGame(entry.game_id);
        detail.levels = prepareLevels(detail);
        if (!cancelled) setGame(detail);
      } catch (err) {
        if (!cancelled) setError(err);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  // Open a session and play when the game screen opens; close it when leaving.
  useEffect(() => {
    if (sub !== 'play' || !game) return undefined;
    let cancelled = false;
    const current = new QuickMatchRun(playerId, game.game_id);
    run.current = current;
    saves.current = Promise.resolve();
    setPhase('starting');
    setResult({ won: false, levelsPassed: 0 });
    setError(null);
    // Start on the next tick, so an effect that is set up and torn down at once
    // (React's dev StrictMode) never opens a session.
    const startTimer = setTimeout(() =>
      current
        .start(null)
        .then(() => !cancelled && setPhase('playing'))
        .catch((err) => !cancelled && setError(err))
    );
    const onPageHide = () => current.abandon({ keepalive: true });
    window.addEventListener('pagehide', onPageHide);
    return () => {
      cancelled = true;
      clearTimeout(startTimer);
      window.removeEventListener('pagehide', onPageHide);
      if (run.current === current) current.abandon();
    };
  }, [sub, game, gameKey, playerId]);

  // Levels are saved in the background, in order, while the game goes on.
  function onLevelEnd(attempt) {
    const current = run.current;
    saves.current = saves.current.then(() => current.saveAttempt(attempt));
  }

  async function onGameEnd(ended) {
    const current = run.current;
    setResult(ended);
    setPhase('finishing');
    try {
      await saves.current;
      await current.finish();
      run.current = null; // finished, so leaving doesn't need to end the session again
      setPhase('complete');
    } catch (err) {
      setError(err);
    }
  }

  function retryFinish() {
    setError(null);
    saves.current = saves.current.catch(() => {});
    onGameEnd(result);
  }

  if (sub !== '' && sub !== 'play') return <Navigate to={BASE} replace />;

  return (
    <section className="qm-page sr-page">
      <header className="qm-heading">
        <div>
          <p className="eyebrow-dark">Memory</p>
          <h1>{GAME_NAME}</h1>
        </div>
        {game && <span className="qm-level-label">{game.levels.length} levels</span>}
      </header>
      <ErrorMessage error={error} />
      {!game && !error && <p role="status">Loading game…</p>}
      {!game && error && <p>Check that the backend is running and the game catalog is loaded.</p>}

      {game && sub === '' && <MatrixTutorial onStart={() => navigate(`${BASE}/play`)} />}

      {game && sub === 'play' && phase === 'starting' && !error && (
        <div className="qm-panel" role="status">
          Starting game…
        </div>
      )}
      {game && sub === 'play' && phase === 'playing' && (
        <MatrixBoard
          key={gameKey}
          levels={game.levels}
          onLevelEnd={onLevelEnd}
          onGameEnd={onGameEnd}
        />
      )}
      {game && sub === 'play' && phase === 'finishing' && (
        <div className="qm-panel">
          {error ? (
            <>
              <p>Your results haven't finished saving.</p>
              <button type="button" onClick={retryFinish}>
                Retry saving
              </button>
            </>
          ) : (
            <p role="status">Saving your results…</p>
          )}
        </div>
      )}
      {game && sub === 'play' && phase === 'complete' && (
        <div className="qm-panel qm-centered">
          <p className="eyebrow-dark">Results saved</p>
          <h2>{result.won ? 'You passed every level!' : `Level ${result.levelsPassed} reached`}</h2>
          <p>
            You passed {result.levelsPassed} of {game.levels.length} levels.
          </p>
          <div className="button-row">
            <button type="button" onClick={() => setGameKey((k) => k + 1)}>
              Play again
            </button>
            <Link className="button secondary" to={BASE}>
              How to play
            </Link>
            <Link className="button secondary" to={`/stats?game_id=${game.game_id}`}>
              View my stats
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
