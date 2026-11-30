import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getGame, listGames } from '../api/catalogApi.js';
import ErrorMessage from '../components/ErrorMessage.jsx';
import { EMPTY_CHECK_IN, toCheckIn } from '../components/checkIn.js';
import SessionCheckIn from '../components/SessionCheckIn.jsx';
import FlexibilityRound from '../games/flexibility/FlexibilityRound.jsx';
import { FlexibilityRun } from '../games/flexibility/gameRun.js';
import { prepareLevels, readRules } from '../games/flexibility/logic.js';
import '../games/quick-match/quickMatch.css';
import '../games/flexibility/flexibility.css';

// Same flow as Quick Match: intro (+ optional check-in) -> level -> save -> next level or finish.
export default function FlexibilityPage({ playerId }) {
  const [game, setGame] = useState(null);
  const [phase, setPhase] = useState('intro');
  const [error, setError] = useState(null);
  const [levelIndex, setLevelIndex] = useState(0);
  const [attempt, setAttempt] = useState(null);
  const [score, setScore] = useState(0);
  const [checkIn, setCheckIn] = useState(EMPTY_CHECK_IN);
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
        const entry = (await listGames()).find((item) => item.name === 'Flexibility');
        if (!entry) throw new Error('Flexibility is missing from the game catalog.');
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
  const lastLevel = game && levelIndex === game.levels.length - 1;

  async function start(event) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setError(null);
    setPhase('starting');
    try {
      run.current ??= new FlexibilityRun(playerId, game.game_id);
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

  function playAgain() {
    run.current = null;
    setLevelIndex(0);
    setAttempt(null);
    setScore(0);
    setCheckIn(EMPTY_CHECK_IN);
    setPhase('intro');
  }

  return (
    <section className="qm-page">
      <header className="qm-heading">
        <div>
          <p className="eyebrow-dark">Cognitive flexibility</p>
          <h1>Flexibility</h1>
        </div>
        {game && (
          <span className="qm-level-label">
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
        <form className="qm-panel" onSubmit={start}>
          <h2>Same word. Two rules.</h2>
          <p>A color word appears, drawn in colored ink.</p>
          <p>A label tells you the rule: tap the INK color, or tap the WORD.</p>
          <div className="qm-example" aria-label="Example: the word RED drawn in blue ink">
            <strong style={{ color: '#1c7ed6' }}>RED</strong>
            <span aria-hidden="true">→</span>
            <span>INK: Blue · WORD: Red</span>
          </div>
          <p>
            Use the buttons or keys <kbd>1</kbd> to <kbd>4</kbd>.
          </p>
          <p className="muted">The rule keeps changing, so read the label every time.</p>
          <p className="muted">A wrong or slow answer is one error. Pass to unlock the next level.</p>
          <p className="muted">Your score is the highest level passed.</p>
          <SessionCheckIn
            value={checkIn}
            onChange={setCheckIn}
            disabled={phase === 'starting' || run.current?.sessionId != null}
          />
          <button type="submit" className="qm-primary" disabled={phase === 'starting'}>
            {phase === 'starting' ? 'Starting…' : 'Start game'}
          </button>
        </form>
      )}

      {phase === 'ready' && (
        <div className="qm-panel qm-centered">
          <h2>Level {level.level_number}</h2>
          <p>
            {rules.trialCount} words · {(rules.timeLimit / 1000).toFixed(1)} seconds each
          </p>
          <p>
            Up to {rules.maxErrors} {rules.maxErrors === 1 ? 'error' : 'errors'} allowed.
          </p>
          <button type="button" className="qm-primary" onClick={() => setPhase('playing')}>
            Begin level
          </button>
          <button type="button" className="ghost" onClick={finish}>
            Finish game
          </button>
        </div>
      )}

      {phase === 'playing' && (
        <FlexibilityRound key={level.level_id} level={level} onComplete={save} />
      )}
      {phase === 'saving' && (
        <div className="qm-panel" role="status">
          Saving level…
        </div>
      )}
      {phase === 'save-error' && (
        <div className="qm-panel">
          <p>Your level result is waiting to be saved.</p>
          <button type="button" onClick={() => save(attempt)}>
            Retry saving
          </button>
        </div>
      )}
      {phase === 'result' && (
        <div className="qm-panel qm-centered">
          <h2>
            {attempt.passed
              ? lastLevel
                ? 'All levels passed!'
                : 'Level passed!'
              : 'Game complete'}
          </h2>
          <p>
            {attempt.error_count} {attempt.error_count === 1 ? 'error' : 'errors'} ·{' '}
            {(attempt.duration_ms / 1000).toFixed(2)} seconds answering
          </p>
          <p>
            Highest level passed <strong>{score}</strong>
          </p>
          {attempt.passed && !lastLevel && (
            <button
              type="button"
              className="qm-primary"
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
            className={attempt.passed && !lastLevel ? 'secondary' : 'qm-primary'}
            onClick={finish}
          >
            Save and finish
          </button>
        </div>
      )}
      {phase === 'finishing' && (
        <div className="qm-panel" role="status">
          Finishing game…
        </div>
      )}
      {phase === 'finish-error' && (
        <div className="qm-panel">
          <p>Your results are saved. Finishing the game is still pending.</p>
          <button type="button" onClick={finish}>
            Retry finishing
          </button>
        </div>
      )}
      {phase === 'complete' && (
        <div className="qm-panel qm-centered">
          <p className="eyebrow-dark">Results saved</p>
          <h2>Level {score} reached</h2>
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
```[cite: 10]

#### 2. `src/games/flexibility1/logic.test.js`
```javascript
import { describe, expect, it } from '@jest/globals';
import { judgeResponse, makeAttempt, makeTrials, prepareLevels, readRules } from './logic.js';

const level = {
  level_id: 27,
  game_id: 5,
  level_number: 1,
  settings: {
    trial_count: 12,
    time_limit: 4000,
    max_errors: 3,
    switch_probability: 0.2,
    conflict_ratio: 0.3,
  },
};
const startedAt = '2026-11-22T20:00:00.123Z';
const ok = { correct: true, timedOut: false, durationMs: 400 };
const bad = { correct: false, timedOut: false, durationMs: 500 };

describe('Flexibility rules', () => {
  it('reads the level settings', () => {
    expect(readRules(level)).toEqual({
      trialCount: 12,
      timeLimit: 4000,
      maxErrors: 3,
      switchProbability: 0.2,
      conflictRatio: 0.3,
    });
  });

  it.each([
    { trial_count: 1 },
    { time_limit: 0 },
    { time_limit: '4000' },
    { max_errors: -1 },
    { max_errors: 12 },
    { switch_probability: 1.5 },
    { conflict_ratio: -0.1 },
    { conflict_ratio: undefined },
  ])('rejects unusable settings %p', (settings) => {
    expect(() => readRules({ ...level, settings: { ...level.settings, ...settings } })).toThrow(
      'invalid settings'
    );
  });

  it('orders levels and checks the game', () => {
    const second = { ...level, level_id: 28, level_number: 2 };
    const game = {
      name: 'Flexibility',
      game_id: 5,
      domain_name: 'cognitive_flexibility',
      levels: [second, level],
    };
    expect(prepareLevels(game).map((l) => l.level_id)).toEqual([27, 28]);
    expect(() => prepareLevels({ ...game, levels: [second] })).toThrow('start at level 1');
    expect(() => prepareLevels({ ...game, levels: [] })).toThrow('no configured levels');
    expect(() => prepareLevels({ ...game, domain_name: 'memory' })).toThrow('cognitive_flexibility');
    expect(() => prepareLevels({ ...game, game_id: 9 })).toThrow('belong to this game');
  });
});

describe('Flexibility trials and scoring', () => {
  const rules = readRules(level);

  it('has an exact conflict count and answers that follow the rule', () => {
    for (let seed = 0; seed < 100; seed++) {
      const trials = makeTrials(rules, seed);
      expect(trials).toHaveLength(12);
      expect(trials.filter((t) => t.conflict)).toHaveLength(4);
      for (const t of trials) {
        expect(t.ink === t.word).toBe(!t.conflict);
        expect(t.answer).toBe(t.rule === 'ink' ? t.ink : t.word);
      }
    }
  });

  it('never switches at probability 0 and always switches at probability 1', () => {
    const never = { ...rules, switchProbability: 0 };
    const always = { ...rules, switchProbability: 1 };
    for (let seed = 0; seed < 50; seed++) {
      expect(new Set(makeTrials(never, seed).map((t) => t.rule)).size).toBe(1);
      const trials = makeTrials(always, seed);
      expect(trials.slice(1).every((t, i) => t.rule !== trials[i].rule)).toBe(true);
    }
  });

  it('is reproducible per seed', () => {
    expect(makeTrials(rules, 7)).toEqual(makeTrials(rules, 7));
    expect(makeTrials(rules, 7)).not.toEqual(makeTrials(rules, 8));
  });

  it('judges an answer with an exclusive deadline', () => {
    const trial = { answer: 2 };
    expect(judgeResponse(trial, 2, 999, 1000).correct).toBe(true);
    expect(judgeResponse(trial, 1, 999, 1000).correct).toBe(false);
    expect(judgeResponse(trial, 2, 1000, 1000)).toEqual({
      correct: false,
      timedOut: true,
      durationMs: 1000,
    });
    expect(judgeResponse(trial, null, 200, 1000).timedOut).toBe(true);
  });

  it('builds the schema-compatible attempt payload at the error boundary', () => {
    const full = [...Array(9).fill(ok), bad, bad, bad];
    expect(makeAttempt(level, full, startedAt)).toEqual({
      level_id: 27,
      started_at: startedAt,
      passed: true,
      duration_ms: 5100,
      error_count: 3,
    });
    expect(makeAttempt(level, [...Array(8).fill(ok), bad, bad, bad, bad], startedAt).passed).toBe(
      false
    );
    expect(makeAttempt(level, [ok], startedAt).passed).toBe(false);
    expect(makeAttempt(level, Array(12).fill(ok), startedAt, true).passed).toBe(false);
  });
});
```[cite: 14]

