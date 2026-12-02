import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getGame, listGames } from '../api/catalogApi.js';
import ErrorMessage from '../components/ErrorMessage.jsx';
import SessionCheckIn from '../components/SessionCheckIn.jsx';
import { EMPTY_CHECK_IN, toCheckIn } from '../components/checkIn.js';
// Quick Match's run holds the session -> game play -> level attempt lifecycle, with retries.
// Nothing in it is specific to Quick Match, so Signal Lights uses it as is.
import { QuickMatchRun as GameRun } from '../games/quick-match/gameRun.js';
import Car from '../games/signal-lights/Car.jsx';
import Celebration from '../games/signal-lights/Celebration.jsx';
import ColourStudio from '../games/signal-lights/ColourStudio.jsx';
import RouteMap from '../games/signal-lights/RouteMap.jsx';
import SignalLightsRound from '../games/signal-lights/SignalLightsRound.jsx';
import StreetScene from '../games/signal-lights/StreetScene.jsx';
import TrafficLight from '../games/signal-lights/TrafficLight.jsx';
import { prepareLevels, readRules } from '../games/signal-lights/logic.js';
import { colour, loadPalette, paletteStyle, savePalette } from '../games/signal-lights/palette.js';
import '../games/signal-lights/signalLights.css';

export default function SignalLightsPage({ playerId }) {
  const [game, setGame] = useState(null);
  const [phase, setPhase] = useState('intro');
  const [error, setError] = useState(null);
  const [levelIndex, setLevelIndex] = useState(0);
  const [attempt, setAttempt] = useState(null);
  const [score, setScore] = useState(0);
  const [checkIn, setCheckIn] = useState(EMPTY_CHECK_IN);
  const [palette, setPalette] = useState(() => loadPalette(playerId));
  const run = useRef(null);
  const busy = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    const onPageHide = () => run.current?.abandon({ keepalive: true });
    window.addEventListener('pagehide', onPageHide);
    return () => {
      mounted.current = false;
      window.removeEventListener('pagehide', onPageHide);
      run.current?.abandon();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const entry = (await listGames()).find((item) => item.name === 'Signal Lights');
        if (!entry) throw new Error('Signal Lights is missing from the game catalog.');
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

  const level = game?.levels[levelIndex];
  const rules = level && readRules(level);
  const stopName = colour(palette.stop).name;
  const slowName = colour(palette.slow).name;
  const goName = colour(palette.go).name;
  const lastLevel = game && levelIndex === game.levels.length - 1;

  async function start(event) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setError(null);
    setPhase('starting');
    try {
      run.current ??= new GameRun(playerId, game.game_id);
      await run.current.start(toCheckIn(checkIn));
      if (!mounted.current) {
        await run.current.abandon();
        return;
      }
      setPhase('ready');
    } catch (err) {
      setError(err);
      setPhase('intro');
    } finally {
      busy.current = false;
    }
  }

  async function save(result) {
    if (busy.current) return;
    busy.current = true;
    setAttempt(result);
    setPhase('saving');
    setError(null);
    try {
      await run.current.saveAttempt(result);
      if (result.passed) setScore(level.level_number);
      setPhase('result');
    } catch (err) {
      setError(err);
      setPhase('save-error');
    } finally {
      busy.current = false;
    }
  }

  async function finish() {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    setPhase('finishing');
    try {
      const play = await run.current.finish();
      setScore(play.score);
      setPhase('complete');
    } catch (err) {
      setError(err);
      setPhase('finish-error');
    } finally {
      busy.current = false;
    }
  }

  function changePalette(next) {
    setPalette(next);
    savePalette(playerId, next);
  }

  function playAgain() {
    run.current = null;
    setLevelIndex(0);
    setAttempt(null);
    setScore(0);
    setCheckIn(EMPTY_CHECK_IN);
    setPhase('intro');
  }

  return (
    <section className="sl-page" style={paletteStyle(palette)}>
      <header className="sl-heading sl-sign">
        <div>
          <p className="sl-sign-eyebrow">Attention</p>
          <h1>Signal Lights</h1>
        </div>
        {game && (
          <span className="sl-level-label">
            {phase === 'intro' || phase === 'starting' || phase === 'complete'
              ? `${game.levels.length} levels`
              : `Level ${level.level_number} / ${game.levels.length}`}
          </span>
        )}
      </header>
      <ErrorMessage error={error} />
      {!game && !error && <p role="status">Loading game…</p>}
      {!game && error && <p>Check that the backend is running and the game catalog is loaded.</p>}

      {game && (phase === 'intro' || phase === 'starting') && (
        <form className="sl-panel" onSubmit={start}>
          <h2>Watch one light. Ignore the rest.</h2>
          <p>
            A row of traffic lights appears and one has a white outline. Say what colour{' '}
            <strong>that</strong> light is. The other lights are there to throw you off.
          </p>
          <div
            className="sl-example"
            role="img"
            aria-label={`Example: the outlined light is ${stopName} while the others are ${goName} and ${slowName}, so the answer is ${stopName}`}
          >
            <StreetScene className="sl-scene-small" road={<Car className="sl-car-cruise" />}>
              <TrafficLight lit="go" />
              <TrafficLight lit="stop" target />
              <TrafficLight lit="slow" />
            </StreetScene>
            <p className="sl-example-answer">
              Answer: <span className="sl-chip sl-chip-stop">← {stopName}</span>
            </p>
          </div>
          <p>Press the arrow for the lamp that is lit, or tap the buttons:</p>
          <ul className="sl-key-list">
            <li>
              Top <span className="sl-chip sl-chip-stop">← {stopName}</span>
            </li>
            <li>
              Middle <span className="sl-chip sl-chip-slow">↓ {slowName}</span>
            </li>
            <li>
              Bottom <span className="sl-chip sl-chip-go">→ {goName}</span>
            </li>
          </ul>
          <ColourStudio
            palette={palette}
            onChange={changePalette}
            disabled={phase === 'starting'}
          />
          <p className="muted">
            Each level adds lights, more of them show a different colour, and you get less time. A
            wrong answer or timeout counts as one error. Pass to unlock the next level. Your score
            is the highest level passed.
          </p>
          <SessionCheckIn
            value={checkIn}
            onChange={setCheckIn}
            disabled={phase === 'starting' || run.current?.sessionId != null}
          />
          <button type="submit" className="sl-primary" disabled={phase === 'starting'}>
            {phase === 'starting' ? 'Starting…' : 'Start game'}
          </button>
        </form>
      )}

      {phase === 'ready' && (
        <div className="sl-panel sl-centered">
          <TrafficLight lit="all" label="Traffic light" />
          <h2>Level {level.level_number}</h2>
          <RouteMap total={game.levels.length} passed={score} current={level.level_number} />
          <p>
            {rules.trialCount} rounds · {rules.lightCount} lights ·{' '}
            {(rules.timeLimit / 1000).toFixed(2)} seconds per round
          </p>
          <p>
            Up to {rules.maxErrors} {rules.maxErrors === 1 ? 'error' : 'errors'} allowed.
          </p>
          <button type="button" className="sl-primary" onClick={() => setPhase('playing')}>
            Begin level
          </button>
          <button type="button" className="ghost" onClick={finish}>
            Finish game
          </button>
        </div>
      )}

      {phase === 'playing' && (
        <SignalLightsRound key={level.level_id} level={level} palette={palette} onComplete={save} />
      )}
      {phase === 'saving' && (
        <div className="sl-panel" role="status">
          Saving level…
        </div>
      )}
      {phase === 'save-error' && (
        <div className="sl-panel">
          <p>Your level result is waiting to be saved.</p>
          <button type="button" onClick={() => save(attempt)}>
            Retry saving
          </button>
        </div>
      )}
      {phase === 'result' && (
        <div className="sl-panel sl-centered">
          {attempt.passed ? (
            <Celebration
              levelNumber={level.level_number}
              totalLevels={game.levels.length}
              errorCount={attempt.error_count}
            />
          ) : (
            <>
              <TrafficLight lit="stop" label="Stop" />
              <h2>Game complete</h2>
            </>
          )}
          <p>
            {attempt.error_count} {attempt.error_count === 1 ? 'error' : 'errors'} ·{' '}
            {(attempt.duration_ms / 1000).toFixed(2)} seconds answering
          </p>
          <RouteMap total={game.levels.length} passed={score} />
          <p>
            Highest level passed <strong>{score}</strong>
          </p>
          {attempt.passed && !lastLevel && (
            <button
              type="button"
              className="sl-primary"
              onClick={() => {
                setLevelIndex((value) => value + 1);
                setPhase('ready');
              }}
            >
              Next level
            </button>
          )}
          <button
            type="button"
            className={attempt.passed && !lastLevel ? 'secondary' : 'sl-primary'}
            onClick={finish}
          >
            Save and finish
          </button>
        </div>
      )}
      {phase === 'finishing' && (
        <div className="sl-panel" role="status">
          Finishing game…
        </div>
      )}
      {phase === 'finish-error' && (
        <div className="sl-panel">
          <p>Your results are saved. Finishing the game is still pending.</p>
          <button type="button" onClick={finish}>
            Retry finishing
          </button>
        </div>
      )}
      {phase === 'complete' && (
        <div className="sl-panel sl-centered">
          <p className="eyebrow-dark">Results saved</p>
          <h2>Level {score} reached</h2>
          <StreetScene className="sl-scene-small" road={<Car className="sl-car-arrive" />}>
            <TrafficLight lit="go" label="Go" />
          </StreetScene>
          <RouteMap total={game.levels.length} passed={score} />
          <p>
            You passed {score} of {game.levels.length} levels.
          </p>
          <div className="button-row">
            <button type="button" onClick={playAgain}>
              Play again
            </button>
            <Link className="button secondary" to={`/stats?game_id=${game.game_id}`}>
              View my stats
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
