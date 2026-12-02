import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Car from './Car.jsx';
import StreetScene from './StreetScene.jsx';
import TrafficLight from './TrafficLight.jsx';
import { judgeResponse, makeAttempt, makeTrials, readRules } from './logic.js';
import { LAMPS, colour } from './palette.js';

const READY_MS = 900;
const GAP_MS = 250;
const FEEDBACK_MS = 300;

const KEY_ANSWERS = { ArrowLeft: 'stop', ArrowDown: 'slow', ArrowRight: 'go' };
const ARROWS = { stop: '←', slow: '↓', go: '→' };

export default function SignalLightsRound({ level, palette, onComplete }) {
  const rules = readRules(level);
  const [trials] = useState(() => makeTrials(rules, Date.now()));
  const [phase, setPhase] = useState('ready');
  const [index, setIndex] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const responses = useRef([]);
  const startedAt = useRef(null);
  const trialStart = useRef(0);
  const locked = useRef(true);
  const complete = useRef(false);
  const respondRef = useRef(null);
  const stageRef = useRef(null);
  const errorCount = responses.current.filter((response) => !response.correct).length;
  const trial = trials[index];

  function finish(aborted = false) {
    if (complete.current) return;
    complete.current = true;
    locked.current = true;
    onComplete(makeAttempt(level, responses.current, startedAt.current, aborted));
  }

  function respond(answer) {
    if (locked.current || complete.current) return;
    locked.current = true;
    const response = judgeResponse(
      trial,
      answer,
      performance.now() - trialStart.current,
      rules.timeLimit
    );
    responses.current.push(response);
    setFeedback(response);
    setPhase('feedback');
  }
  respondRef.current = respond;

  useLayoutEffect(() => {
    if (phase !== 'question') return;
    trialStart.current = performance.now();
    startedAt.current ??= new Date().toISOString();
    locked.current = false;
    const timer = window.setTimeout(() => respondRef.current(null), rules.timeLimit);
    return () => {
      locked.current = true;
      window.clearTimeout(timer);
    };
  }, [phase, index, rules.timeLimit]);

  useEffect(() => {
    let timer;
    if (phase === 'ready') {
      timer = window.setTimeout(() => setPhase('gap'), READY_MS);
    } else if (phase === 'gap') {
      timer = window.setTimeout(() => setPhase('question'), GAP_MS);
    } else if (phase === 'feedback') {
      timer = window.setTimeout(() => {
        if (responses.current.length === rules.trialCount || errorCount > rules.maxErrors) {
          finish();
        } else {
          setIndex((value) => value + 1);
          setPhase('gap');
        }
      }, FEEDBACK_MS);
    }
    return () => window.clearTimeout(timer);
  }, [phase, errorCount]);

  useEffect(() => {
    stageRef.current?.focus();
    const onKey = (event) => {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      const answer = KEY_ANSWERS[event.key];
      if (!answer) return;
      event.preventDefault();
      respondRef.current(answer);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function stopRound() {
    if (phase === 'question' && !locked.current) {
      locked.current = true;
      responses.current.push(
        judgeResponse(trial, null, performance.now() - trialStart.current, rules.timeLimit)
      );
    }
    startedAt.current ??= new Date().toISOString();
    finish(true);
  }

  // The row stays dark while getting ready and between rounds, so each new row is a fresh look.
  const lit = phase === 'question' || phase === 'feedback';

  const done = responses.current.length / rules.trialCount;

  return (
    <div className="sl-round" ref={stageRef} tabIndex={-1} aria-label="Signal Lights game">
      <div className="sl-round-status">
        <span>
          Round {Math.min(index + 1, rules.trialCount)} of {rules.trialCount}
        </span>
        <span>
          Errors {errorCount} / {rules.maxErrors}
        </span>
      </div>
      <div
        className="sl-drive"
        role="progressbar"
        aria-label="Rounds completed"
        aria-valuemin={0}
        aria-valuemax={rules.trialCount}
        aria-valuenow={responses.current.length}
      >
        <span className="sl-drive-car" style={{ left: `${done * 100}%` }}>
          <Car />
        </span>
      </div>
      <div className="sl-stage">
        <p className="sl-prompt">
          {phase === 'ready' ? 'Get ready…' : 'What colour is the outlined light?'}
        </p>
        <StreetScene
          className={phase === 'feedback' ? (feedback.correct ? 'sl-correct' : 'sl-incorrect') : ''}
        >
          {trial.lights.map((signal, i) => {
            const target = lit && i === trial.target;
            return (
              <TrafficLight
                key={i}
                lit={lit ? signal : null}
                target={target}
                label={
                  lit
                    ? `${target ? 'Outlined light' : 'Light'}: ${colour(palette[signal]).name}`
                    : 'Light off'
                }
              />
            );
          })}
        </StreetScene>
        <div className="sl-timer" key={`${index}-${phase}`} aria-hidden="true">
          {phase === 'question' && <span style={{ animationDuration: `${rules.timeLimit}ms` }} />}
        </div>
        <p className="sl-feedback" role="status">
          {phase === 'feedback'
            ? feedback.timedOut
              ? '✗ Time ran out'
              : feedback.correct
                ? '✓ Correct'
                : '✗ Incorrect'
            : ' '}
        </p>
      </div>
      <div className="sl-controls">
        {LAMPS.map((lamp) => (
          <button
            key={lamp}
            type="button"
            className={`sl-answer-${lamp}`}
            disabled={phase !== 'question'}
            onClick={() => respond(lamp)}
          >
            <kbd>{ARROWS[lamp]}</kbd> {colour(palette[lamp]).name}
          </button>
        ))}
      </div>
      <button type="button" className="ghost sl-end" onClick={stopRound}>
        End game
      </button>
    </div>
  );
}
