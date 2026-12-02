import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { getGame, listGames } from '../api/catalogApi.js';
import {
  finishGamePlay,
  listLevelAttempts,
  recordLevelAttempt,
  startGamePlay,
} from '../api/gamePlaysApi.js';
import { getMemoryAge } from '../api/memoryStatsApi.js';
import { createCheckIn, endSession, startSession } from '../api/sessionsApi.js';
import { getGameSummaries } from '../api/statsApi.js';
import { recordTrials } from '../api/trialsApi.js';
import ErrorMessage from '../components/ErrorMessage.jsx';
import SessionCheckIn from '../components/SessionCheckIn.jsx';
import { EMPTY_CHECK_IN, toCheckIn } from '../components/checkIn.js';
import { createRng } from '../games/drift/random.js';
import { createPlayRecorder } from '../games/drift/playRecorder.js';
import Creature, { CreatureRings } from '../games/lookalikes/Creature.jsx';
import GoalsPanel from '../games/lookalikes/GoalsPanel.jsx';
import { LevelTrail, habitatFor, habitatStyle } from '../games/lookalikes/Habitats.jsx';
import Icon from '../games/lookalikes/Icons.jsx';
import LookalikesGame from '../games/lookalikes/LookalikesGame.jsx';
import LookalikesTutorial from '../games/lookalikes/LookalikesTutorial.jsx';
import MemoryAgePanel from '../games/lookalikes/MemoryAgePanel.jsx';
import PracticeMode from '../games/lookalikes/PracticeMode.jsx';
import { diffParts, encode, randomCreature } from '../games/lookalikes/creatures.js';
import { bestDetailScore, closestFromServer, readGoals } from '../games/lookalikes/goals.js';
import { makeLure } from '../games/lookalikes/lures.js';
import { warmFonts } from '../games/lookalikes/warmFonts.js';
import { makeLookalikesApi } from '../games/lookalikes/recorder.js';
import { attemptPayload, levelResult, trialRows } from '../games/lookalikes/scoring.js';
import { GAME_NAME, findGame, prepareLevels } from '../games/lookalikes/settings.js';
import '../games/lookalikes/lookalikes.css';

// The page is part of the main bundle, so this runs at app start (login screen), in idle time.
warmFonts();

const CLIENT = {
  startSession,
  startGamePlay,
  listLevelAttempts,
  recordLevelAttempt,
  recordTrials,
  finishGamePlay,
  endSession,
};

// A random 31-bit seed, so every run meets new creatures.
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;

const HOW_TO = [
  ['new', 'New', "A creature you haven't seen before.", ['1', 'N']],
  ['lookalike', 'Lookalike', 'A near-twin of an earlier one: a part has changed.', ['2', 'L']],
  ['seen', 'Seen', 'An exact repeat of one you saw earlier, every part the same.', ['3', 'S']],
];

// The header's field-guide plate: one creature as New, the same creature as Seen, and its
// near-twin as Lookalike with the changed part ringed. The same on every visit.
function usePlate() {
  return useMemo(() => {
    const rng = createRng(20261201);
    const base = randomCreature(rng, { families: [0] });
    let twin;
    let rings = [];
    try {
      twin = makeLure(rng, base, 3);
      rings = diffParts(base, twin).map((d) => d.part);
    } catch {
      twin = randomCreature(rng, { families: [0] });
    }
    const card = (kind, label, icon, creature, ringed = []) => ({
      kind,
      label,
      icon,
      creature,
      code: encode(creature),
      rings: ringed,
    });
    return [
      card('new', 'New', 'new', base),
      card('seen', 'Seen', 'seen', base),
      card('lookalike', 'Lookalike', 'lookalike', twin, rings),
    ];
  }, []);
}

function Landing({
  profileKey,
  game,
  levels,
  best,
  memoryAge,
  onRetryMemoryAge,
  checkIn,
  onCheckIn,
  onStart,
  onPractice,
  onTutorial,
}) {
  const plate = usePlate();
  const remembered = useMemo(() => readGoals(profileKey), [profileKey]);
  const detail = bestDetailScore(memoryAge.data);
  const serverClosest = closestFromServer(memoryAge.data);
  const closestKnown = [remembered.closestBin, serverClosest].filter((b) => b !== null);
  const closestBin = closestKnown.length ? Math.min(...closestKnown) : null;
  const bestLevel = best.state === 'ready' ? best.value : 0;
  const nextLevel = Math.min(levels.length, bestLevel + 1);
  const nextHabitat = habitatFor(nextLevel);
  const practiceReady = best.state !== 'loading';
  const slips = [...new Set(levels.map((l) => l.maxErrors))];
  const slipText =
    slips.length === 1
      ? `${slips[0]} ${slips[0] === 1 ? 'slip' : 'slips'} per level`
      : 'A few slips per level';
  return (
    <section
      className="la-landing"
      style={habitatStyle(nextLevel)}
      aria-labelledby="la-landing-title"
    >
      <div className="la-hero">
        <div className="la-hero-copy">
          <p className="la-eyebrow">Memory · field guide</p>
          <h1 id="la-landing-title" className="la-hero-title">
            {GAME_NAME}
          </h1>
          <p className="la-hero-tagline">
            {game.instructions ||
              "Creatures appear one at a time. Log the new ones, spot exact repeats, and catch the lookalikes: near-twins of ones you've already seen."}
          </p>
          <ul className="la-hero-meta" aria-label="About a run">
            <li className="la-chip">
              <Icon name="flag" size={14} /> {levels.length} levels
            </li>
            <li className="la-chip">
              <Icon name="clock" size={14} /> About 7 minutes
            </li>
            <li className="la-chip">
              <Icon name="cross" size={14} /> {slipText}
            </li>
          </ul>
          <div className="la-hero-actions">
            <button
              type="button"
              className="la-btn la-btn-primary la-btn-big"
              data-la-action="start-game"
              onClick={onStart}
            >
              Start <Icon name="arrow" size={18} />
            </button>
            <button type="button" className="la-btn" data-la-action="tutorial" onClick={onTutorial}>
              <Icon name="book" size={18} /> Tutorial
            </button>
            <button
              type="button"
              className="la-btn"
              data-la-action="practice"
              aria-disabled={practiceReady ? undefined : 'true'}
              onClick={() => practiceReady && onPractice()}
            >
              <Icon name="leaf" size={18} />
              {practiceReady ? 'Practice' : 'Practice (loading…)'}
            </button>
          </div>
        </div>
        <div className="la-plate" aria-hidden="true">
          {plate.map((p, i) => (
            <figure
              key={p.kind}
              className={`la-plate-card la-plate-card--${p.kind}`}
              style={{ '--i': i }}
            >
              <div className="la-plate-art">
                <Creature creature={p.creature} code={p.code} />
                <CreatureRings className="la-rings--stage" creature={p.creature} parts={p.rings} />
              </div>
              <figcaption>
                <span className="la-plate-no">No. {String(i + 1).padStart(2, '0')}</span>
                <span className="la-plate-label">
                  <Icon name={p.icon} size={14} /> {p.label}
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>

      <div className="la-landing-cols">
        <div className="la-landing-col">
          <ul className="la-howto" aria-label="How to play">
            {HOW_TO.map(([key, title, text, keys]) => (
              <li key={key} className={`la-howto-${key}`}>
                <span className="la-answer-icon" aria-hidden="true">
                  <Icon name={key} size={22} />
                </span>
                <b>{title}</b>
                <span>{text}</span>
                <span className="la-howto-keys">
                  Keys <kbd>{keys[0]}</kbd> <kbd>{keys[1]}</kbd>
                </span>
              </li>
            ))}
          </ul>

          <div className="la-panel la-trailcard">
            <div className="la-trailcard-head">
              <h2>Your field trail</h2>
              {best.state === 'loading' && <p className="la-muted la-small">Loading…</p>}
              {best.state === 'error' && (
                <p className="la-muted la-small">Couldn&apos;t load your best score.</p>
              )}
              {best.state === 'ready' && (
                <p className="la-best">
                  {best.value > 0 ? (
                    <>
                      <span className="la-best-value">Level {best.value}</span>
                      <span className="la-muted la-small">highest level cleared</span>
                    </>
                  ) : (
                    <span className="la-muted la-small">No runs yet. Your first run sets it.</span>
                  )}
                </p>
              )}
            </div>
            <LevelTrail
              count={levels.length}
              statusOf={(n) => (n <= bestLevel ? 'passed' : n === nextLevel ? 'current' : 'todo')}
            />
            <p className="la-trailcard-next">
              <Icon name={nextHabitat.icon} size={16} />
              <span>
                Next stop: level {nextLevel}, <b>{nextHabitat.name}</b>
              </span>
            </p>
          </div>

          <GoalsPanel
            detail={detail}
            closestBin={closestBin}
            goalText={remembered.goal}
            loading={memoryAge.state === 'loading'}
            compact
          />
        </div>
        <div className="la-landing-col">
          <div className="la-landing-grid">
            <MemoryAgePanel
              state={memoryAge.state}
              data={memoryAge.data}
              onRetry={onRetryMemoryAge}
              compact
            />
            <div className="la-landing-side">
              <div className="la-panel">
                <h2>Before you start</h2>
                <p className="la-muted la-small">
                  Keys: <kbd>1</kbd> or <kbd>N</kbd> New, <kbd>2</kbd> or <kbd>L</kbd> Lookalike,{' '}
                  <kbd>3</kbd> or <kbd>S</kbd> Seen. <kbd>Esc</kbd> pauses.
                </p>
                <SessionCheckIn value={checkIn} onChange={onCheckIn} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * One page for /lookalikes (landing), /lookalikes/play, /lookalikes/tutorial and
 * /lookalikes/practice. A single route, so the run in progress and the session it belongs to
 * survive moving between them (as on the Drift page).
 */
export default function LookalikesPage({ playerId }) {
  const navigate = useNavigate();
  const sub = useLocation()
    .pathname.replace(/^\/lookalikes\/?/, '')
    .replace(/\/$/, '');
  const [loaded, setLoaded] = useState({ state: 'loading' });
  const [best, setBest] = useState({ state: 'loading', value: null });
  const [landingAge, setLandingAge] = useState({ state: 'loading', data: null });
  const [checkIn, setCheckIn] = useState(EMPTY_CHECK_IN);
  // { run, runSeed, previousBest, recorder, playId, sessionId, startStatus, startError } while a
  // run is on
  const [playing, setPlaying] = useState(null);
  const [recStatus, setRecStatus] = useState('idle');
  const [runAge, setRunAge] = useState({ state: 'waiting', data: null });
  const [, setSaveTick] = useState(0);
  const [practiceSeed] = useState(randomSeed);

  const mounted = useRef(false);
  const runRef = useRef(0);
  const activeRunRef = useRef(null); // the run on screen, null once the player leaves it
  const startingRef = useRef(false);
  // The open session of this sitting. Every run played here (Play again included) is a play in
  // this one session. It ends when the player leaves /lookalikes/play or closes the page.
  const sessionRef = useRef(null);
  // Save status of each level's { attempt, trials } payload, by payload.
  const levelStatus = useRef(new Map());
  const payloadOf = useRef(new WeakMap());

  const gameId = loaded.game?.game_id ?? null;

  function endSitting({ keepalive = false } = {}) {
    const sid = sessionRef.current;
    if (sid === null) return;
    sessionRef.current = null;
    endSession(sid, keepalive ? { keepalive: true } : undefined).catch(() => {});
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

  // Leaving /lookalikes/play (the browser's back button, say) ends the sitting.
  useEffect(() => {
    if (playing && sub !== 'play') {
      activeRunRef.current = null;
      endSitting();
      setPlaying(null);
    }
  }, [playing, sub]);

  // The game, found by name, and its levels.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const games = await listGames();
        const found = findGame(games);
        if (!found) throw new Error(`The ${GAME_NAME} game is not in the database.`);
        const game = await getGame(found.game_id);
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

  const loadBest = useCallback(() => {
    if (gameId === null) return () => {};
    let cancelled = false;
    getGameSummaries(playerId, { game_id: gameId })
      .then((rows) => {
        const row = rows.find((r) => r.game_id === gameId);
        if (!cancelled) setBest({ state: 'ready', value: row ? Number(row.best_score) || 0 : 0 });
      })
      .catch(
        () =>
          !cancelled && setBest((b) => (b.state === 'ready' ? b : { state: 'error', value: null }))
      );
    return () => {
      cancelled = true;
    };
  }, [playerId, gameId]);

  const loadLandingAge = useCallback(() => {
    if (gameId === null) return () => {};
    let cancelled = false;
    setLandingAge((a) => (a.data ? a : { state: 'loading', data: null }));
    getMemoryAge(playerId, gameId)
      .then((data) => !cancelled && setLandingAge({ state: 'ready', data }))
      .catch(() => !cancelled && setLandingAge({ state: 'error', data: null }));
    return () => {
      cancelled = true;
    };
  }, [playerId, gameId]);

  // Fresh numbers each time the landing page shows.
  const onLanding = sub === '';
  useEffect(() => (onLanding ? loadBest() : undefined), [onLanding, loadBest]);
  useEffect(() => (onLanding ? loadLandingAge() : undefined), [onLanding, loadLandingAge]);
  // Practice needs the best score even when opened directly.
  const needBest = (sub === 'practice' || sub === 'tutorial') && best.state === 'loading';
  useEffect(() => (needBest ? loadBest() : undefined), [needBest, loadBest]);

  // ---- the recorder's status, and the memory age once the run is saved ------------------------
  const recorder = playing?.recorder ?? null;
  useEffect(() => {
    if (!recorder) {
      setRecStatus('idle');
      return undefined;
    }
    setRecStatus(recorder.status);
    return recorder.subscribe(setRecStatus);
  }, [recorder]);

  const runNo = playing?.run ?? 0;
  const finishedRef = useRef(0); // the run whose finish() was called
  const loadRunAge = useCallback(() => {
    if (gameId === null) return () => {};
    let cancelled = false;
    setRunAge({ state: 'loading', data: null });
    getMemoryAge(playerId, gameId)
      .then((data) => {
        if (cancelled) return;
        setRunAge({ state: 'ready', data });
        setLandingAge({ state: 'ready', data });
      })
      .catch(() => !cancelled && setRunAge({ state: 'error', data: null }));
    return () => {
      cancelled = true;
    };
  }, [playerId, gameId]);
  const runSaved = recStatus === 'saved' && finishedRef.current === runNo && runNo > 0;
  useEffect(() => {
    if (!runSaved) return undefined;
    loadBest();
    return loadRunAge();
  }, [runSaved, runNo, loadRunAge, loadBest]);

  // ---- starting a run -------------------------------------------------------------------------
  // Opens the session if there is none (with the check-in), then the play. If the session
  // turns out to have ended already (409), opens a new one once.
  async function beginPlay() {
    for (let attempt = 0; ; attempt++) {
      const opened = sessionRef.current === null;
      if (opened) sessionRef.current = (await startSession(playerId)).session_id;
      const ids = { playId: null };
      const api = trackLevels(makeLookalikesApi(CLIENT), ids);
      const rec = createPlayRecorder(api, {
        playerId,
        gameId,
        sessionId: sessionRef.current,
      });
      try {
        const answers = opened && toCheckIn(checkIn);
        if (answers) await createCheckIn(sessionRef.current, answers);
        await rec.begin();
        return { rec, playId: ids.playId, sessionId: sessionRef.current };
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

  // Wraps the API: notes the play id, and each level's save status for its card.
  function trackLevels(api, ids) {
    const mark = (payload, status) => {
      levelStatus.current.set(payload, status);
      if (mounted.current) setSaveTick((t) => t + 1);
    };
    return {
      ...api,
      async startGamePlay(sessionId, id) {
        const play = await api.startGamePlay(sessionId, id);
        ids.playId = play?.play_id ?? null;
        return play;
      },
      async recordLevelAttempt(playId, payload) {
        mark(payload, 'saving');
        try {
          const result = await api.recordLevelAttempt(playId, payload);
          mark(payload, 'saved');
          return result;
        } catch (error) {
          mark(payload, 'error');
          throw error;
        }
      },
    };
  }

  // The run (and its game) shows at once; L1 is built while the session and play POSTs are in
  // flight, and Begin waits for both.
  async function openPlay(run) {
    if (startingRef.current) return;
    startingRef.current = true;
    setPlaying((p) =>
      p && p.run === run ? { ...p, startStatus: 'starting', startError: null } : p
    );
    try {
      const { rec, playId, sessionId } = await beginPlay();
      if (!mounted.current || activeRunRef.current !== run) {
        // The player left while the run was starting.
        if (activeRunRef.current === null) endSitting();
        return;
      }
      setPlaying((p) =>
        p && p.run === run ? { ...p, recorder: rec, playId, sessionId, startStatus: 'ready' } : p
      );
    } catch (error) {
      if (mounted.current) {
        setPlaying((p) =>
          p && p.run === run ? { ...p, startStatus: 'error', startError: error } : p
        );
      }
    } finally {
      startingRef.current = false;
    }
  }

  function startNewGame() {
    if (startingRef.current || gameId === null) return;
    runRef.current += 1;
    const run = runRef.current;
    activeRunRef.current = run;
    levelStatus.current = new Map();
    setRunAge({ state: 'waiting', data: null });
    setPlaying({
      run,
      runSeed: randomSeed(),
      previousBest: best.state === 'ready' ? best.value : null,
      recorder: null,
      playId: null,
      sessionId: null,
      startStatus: 'starting',
      startError: null,
    });
    navigate('/lookalikes/play', { replace: sub === 'play' });
    openPlay(run);
  }

  // ---- saving each level ----------------------------------------------------------------------
  const handleLevelDone = useCallback(
    (entry, { final }) => {
      const rec = playing?.recorder;
      if (!rec) return;
      const level = loaded.levels[entry.levelIndex];
      const result = levelResult(entry.items, entry.answers, level);
      const payload = {
        attempt: attemptPayload({ levelId: entry.levelId, startedAt: entry.startedWall, result }),
        trials: trialRows(entry.items, entry.answers),
      };
      payloadOf.current.set(entry, payload);
      levelStatus.current.set(payload, 'saving');
      setSaveTick((t) => t + 1);
      rec.record(payload);
      if (final) {
        finishedRef.current = playing.run;
        rec.finish();
      }
    },
    [playing, loaded.levels]
  );

  const levelSaveStatus = (entry) => {
    const payload = payloadOf.current.get(entry);
    if (!payload) return 'idle';
    const status = levelStatus.current.get(payload) ?? 'saving';
    if (status === 'saved') return 'saved';
    return recStatus === 'error' ? 'error' : 'saving';
  };

  const retrySave = useCallback(() => {
    playing?.recorder?.retry();
  }, [playing]);

  function leave() {
    activeRunRef.current = null;
    endSitting();
    setPlaying(null);
    navigate('/lookalikes');
  }

  // ---- render ---------------------------------------------------------------------------------
  if (loaded.state === 'loading') return <p>Loading {GAME_NAME}…</p>;
  if (loaded.state === 'error') {
    return (
      <section>
        <h1>{GAME_NAME}</h1>
        <ErrorMessage error={loaded.error} />
        <p>
          If this mentions a missing game or level setting, the database may need the Lookalikes
          catalog (backend/database/lookalikes_catalog.sql) or a rebuild with
          ./scripts/db_rebuild.sh.
        </p>
      </section>
    );
  }

  if (!['', 'play', 'tutorial', 'practice'].includes(sub))
    return <Navigate to="/lookalikes" replace />;
  // A refresh of /lookalikes/play has no run to show.
  if (sub === 'play' && !playing) return <Navigate to="/lookalikes" replace />;

  if (sub === 'play') {
    const summaryStatus = recStatus === 'idle' ? 'saving' : recStatus;
    return (
      <LookalikesGame
        key={playing.run}
        mode="play"
        levels={loaded.levels}
        runSeed={playing.runSeed}
        startStatus={playing.startStatus}
        startError={playing.startError}
        onRetryStart={() => openPlay(playing.run)}
        onLevelDone={handleLevelDone}
        levelSaveStatus={levelSaveStatus}
        runSaveStatus={summaryStatus}
        onRetrySave={retrySave}
        memoryAge={runAge}
        onRetryMemoryAge={loadRunAge}
        previousBest={playing.previousBest}
        onPlayAgain={startNewGame}
        playAgainDisabled={recStatus !== 'saved' || startingRef.current}
        onPractice={() => navigate('/lookalikes/practice')}
        onQuit={leave}
        sessionId={playing.sessionId}
        playId={playing.playId}
        profileKey={String(playerId)}
      />
    );
  }

  if (sub === 'tutorial') {
    return (
      <LookalikesTutorial
        onStartGame={startNewGame}
        onPractice={() => navigate('/lookalikes/practice')}
        onQuit={() => navigate('/lookalikes')}
        practiceReady={best.state !== 'loading'}
      />
    );
  }

  if (sub === 'practice') {
    return (
      <PracticeMode
        levels={loaded.levels}
        best={best}
        runSeed={practiceSeed}
        onQuit={() => navigate('/lookalikes')}
      />
    );
  }

  return (
    <Landing
      profileKey={String(playerId)}
      game={loaded.game}
      levels={loaded.levels}
      best={best}
      memoryAge={landingAge}
      onRetryMemoryAge={loadLandingAge}
      checkIn={checkIn}
      onCheckIn={setCheckIn}
      onStart={startNewGame}
      onPractice={() => navigate('/lookalikes/practice')}
      onTutorial={() => navigate('/lookalikes/tutorial')}
    />
  );
}
