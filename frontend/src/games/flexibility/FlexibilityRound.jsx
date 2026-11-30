import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { COLORS, RULE_TEXT, judgeResponse, makeAttempt, makeTrials, readRules } from './logic.js';

// One level: a color word appears, a label says which rule to follow (INK or WORD), and the
// player answers with one of four color buttons or the keys 1 to 4.
export default function FlexibilityRound({ level, onComplete }) {
  const rules = readRules(level);
  const [trials] = useState(() => makeTrials(rules, Date.now()));
  const [phase, setPhase] = useState('question');
  const [trial, setTrial] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const responses = useRef([]);
  const startedAt = useRef(null);
  const trialStart = useRef(0);
  const locked = useRef(true);
  const complete = useRef(false);
  const respondRef = useRef(null);
  const stageRef = useRef(null);
  const errorCount = responses.current.filter((r) => !r.correct).length;
  const current = trials[trial];

  function finish(aborted = false) {
    if (complete.current) return;
    complete.current = true;
    locked.current = true;
    startedAt.current ??= new Date().toISOString();
    onComplete(makeAttempt(level, responses.current, startedAt.current, aborted));
  }

  function respond(answer) {
    if (locked.current || complete.current) return;
    locked.current = true;
    const response = judgeResponse(
      current,
      answer,
      performance.now() - trialStart.current,
      rules.timeLimit
    );
    responses.current.push(response);
    setFeedback(response);
    setPhase('feedback');
  }
  respondRef.current = respond;

  // Each word gets its own clock; no answer in time counts as a timeout.
  useLayoutEffect(() => {
    if (phase !== 'question') return undefined;
    trialStart.current = performance.now();
    startedAt.current ??= new Date().toISOString();
    locked.current = false;
    const timer = window.setTimeout(() => respondRef.current(null), rules.timeLimit);
    return () => {
      locked.current = true;
      window.clearTimeout(timer);
    };
  }, [phase, trial, rules.timeLimit]);

  // After an answer: show the result, then either finish or move to the next word.
  useEffect(() => {
    let timer;
    if (phase === 'feedback') {
      timer = window.setTimeout(() => {
        if (responses.current.length === rules.trialCount || errorCount > rules.maxErrors) {
          finish();
        } else {
          setTrial((value) => value + 1);
          setPhase('gap');
        }
      }, 350);
    } else if (phase === 'gap') {
      timer = window.setTimeout(() => setPhase('question'), 150);
    }
    return () => window.clearTimeout(timer);
  }, [phase, errorCount]);

  useEffect(() => {
    stageRef.current?.focus();
    const onKey = (event) => {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      const index = Number(event.key) - 1;
      if (!Number.isInteger(index) || index < 0 || index >= COLORS.length) return;
      event.preventDefault();
      respondRef.current(index);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const showing = phase !== 'gap';
  const cardClass = phase === 'feedback' ? (feedback.correct ? 'qm-correct' : 'qm-incorrect') : '';

  return (
    <div className="qm-round" ref={stageRef} tabIndex={-1} aria-label="Flexibility game">
      <div className="qm-round-status">
        <span>
          Word {Math.min(trial + 1, rules.trialCount)} of {rules.trialCount}
        </span>
        <span>
          Errors {errorCount} / {rules.maxErrors}
        </span>
      </div>
      <progress
        className="qm-progress"
        value={responses.current.length}
        max={rules.trialCount}
        aria-label="Words completed"
      />
      <div className="qm-stage">
        <p className={`fx-rule fx-rule-${current.rule}`} role="status">
          {RULE_TEXT[current.rule]}
        </p>
        <div className={`qm-symbol-card ${cardClass}`}>
          <span
            className="fx-word"
            style={{ color: COLORS[current.ink].ink, visibility: showing ? 'visible' : 'hidden' }}
          >
            {COLORS[current.word].label.toUpperCase()}
          </span>
        </div>
        <div className="qm-timer" key={`${trial}-${phase}`} aria-hidden="true">
          {phase === 'question' && <span style={{ animationDuration: `${rules.timeLimit}ms` }} />}
        </div>
        <p className="qm-feedback" role="status">
          {phase === 'feedback'
            ? feedback.timedOut
              ? 'Time ran out'
              : feedback.correct
                ? 'Correct'
                : 'Incorrect'
            : '\u00a0'}
        </p>
      </div>
      <div className="fx-answers">
        {COLORS.map((color, index) => (
          <button
            key={color.name}
            type="button"
            className="secondary"
            disabled={phase !== 'question'}
            onClick={() => respond(index)}
          >
            <span className="fx-swatch" style={{ background: color.ink }} aria-hidden="true" />
            {color.label} <kbd>{index + 1}</kbd>
          </button>
        ))}
      </div>
      <button type="button" className="ghost qm-end" onClick={() => finish(true)}>
        End game
      </button>
    </div>
  );
}
