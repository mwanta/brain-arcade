import { useEffect, useMemo, useRef } from 'react';
import Creature from './Creature.jsx';
import { HudButton } from './Hud.jsx';
import Icon from './Icons.jsx';
import LookalikesGame from './LookalikesGame.jsx';
import * as tutorial from './tutorial.js';
import './lookalikes.css';

const DEFAULT_OUTRO = {
  title: 'You are ready',
  recap: [
    { response: 'new', label: 'New', keys: ['1', 'N'], line: 'Never seen it' },
    { response: 'lookalike', label: 'Lookalike', keys: ['2', 'L'], line: 'A part changed' },
    { response: 'seen', label: 'Seen', keys: ['3', 'S'], line: 'Exactly the same' },
  ],
  points: [
    'Two slips allowed per level.',
    'The clock starts in the real game.',
    'Lookalikes get closer as you climb.',
  ],
};

const LESSONS = [
  { concept: 'new', label: 'New' },
  { concept: 'seen', label: 'Seen' },
  { concept: 'lookalike', label: 'Lookalike' },
];

const PILL = { teach: 'Lesson', try: 'Your turn', mix: 'Keep going' };

/**
 * The tutorial script from tutorial.js as { items, steps, outro }: `items` are StreamItems for
 * the machine; `steps[i]` = { coach, hint, right, wrong, concept, kind, spotlight, reference,
 * compare, changed } for items[i].
 */
export function readScript(mod = tutorial) {
  const raw =
    (typeof mod.buildTutorial === 'function' && mod.buildTutorial()) ||
    mod.TUTORIAL ||
    mod.TUTORIAL_STEPS ||
    mod.default ||
    [];
  const list = Array.isArray(raw) ? raw : (raw.steps ?? raw.items ?? []);
  const items = [];
  const steps = [];
  list.forEach((step) => {
    const item = step.item ?? step;
    items.push(item);
    steps.push({
      coach: step.coach ?? step.line ?? step.text ?? '',
      hint: step.hint ?? null,
      right: step.right ?? step.onRight ?? step.after?.right ?? step.after ?? null,
      wrong: step.wrong ?? step.onWrong ?? step.after?.wrong ?? null,
      concept: step.concept ?? null,
      kind: step.kind ?? null,
      spotlight: step.spotlight ?? null,
      reference: step.reference ?? null,
      compare: step.compare ?? null,
      changed: step.changed ?? [],
    });
  });
  const outroRaw = (Array.isArray(raw) ? null : raw.outro) ?? mod.IN_THE_GAME ?? mod.OUTRO;
  const outro = outroRaw
    ? {
        title: outroRaw.title ?? DEFAULT_OUTRO.title,
        recap: outroRaw.recap ?? DEFAULT_OUTRO.recap,
        points: outroRaw.points ?? outroRaw.lines ?? DEFAULT_OUTRO.points,
      }
    : DEFAULT_OUTRO;
  return { items, steps, outro };
}

/** A small creature in a framed mini specimen box. */
function Mini({ item }) {
  return (
    <span className="la-mini">
      <Creature creature={item.creature} code={item.code} />
    </span>
  );
}

function TutorialIntro({ game, script }) {
  const ref = useRef(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => ref.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, []);
  const { items } = script;
  const base = items[0];
  const source = items[3] ?? items[0];
  const lure = items[6] ?? items[1];
  return (
    <section className="la-card la-tut-intro" aria-labelledby="la-tut-title">
      <p className="la-eyebrow">Tutorial · about a minute</p>
      <h2 id="la-tut-title" className="la-card-title">
        Three answers. That is the whole game.
      </h2>
      <ol className="la-trio" aria-label="The three answers">
        <li className="la-trio-card la-trio--new">
          <span className="la-trio-pics">{base && <Mini item={base} />}</span>
          <span className="la-trio-name">
            <Icon name="new" size={16} /> New
          </span>
          <span className="la-trio-line">Never seen it</span>
        </li>
        <li className="la-trio-card la-trio--seen">
          <span className="la-trio-pics">
            {base && <Mini item={base} />}
            <span className="la-trio-sign" aria-hidden="true">
              =
            </span>
            {base && <Mini item={base} />}
          </span>
          <span className="la-trio-name">
            <Icon name="seen" size={16} /> Seen
          </span>
          <span className="la-trio-line">Exactly the same</span>
        </li>
        <li className="la-trio-card la-trio--lookalike">
          <span className="la-trio-pics">
            {source && <Mini item={source} />}
            <span className="la-trio-sign" aria-hidden="true">
              ≈
            </span>
            {lure && <Mini item={lure} />}
          </span>
          <span className="la-trio-name">
            <Icon name="lookalike" size={16} /> Lookalike
          </span>
          <span className="la-trio-line">A part changed</span>
        </li>
      </ol>
      <p className="la-muted la-small">No clock here. Take your time.</p>
      <div className="la-card-actions">
        <button
          ref={ref}
          type="button"
          className="la-btn la-btn-primary la-btn-big"
          data-la-action="tutorial-start"
          onClick={game.begin}
        >
          Show me <Icon name="arrow" size={18} />
        </button>
        <button type="button" className="la-btn" data-la-action="tutorial-skip" onClick={game.skip}>
          <Icon name="skip" size={18} /> Skip
        </button>
      </div>
    </section>
  );
}

function InTheGame({ outro, onStartGame, onPractice, practiceReady }) {
  const ref = useRef(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => ref.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <section className="la-card la-outro" aria-labelledby="la-outro-title">
      <div className="la-done-badge" aria-hidden="true">
        <Icon name="book" size={28} />
      </div>
      <h2 id="la-outro-title" className="la-card-title">
        {outro.title}
      </h2>
      <ul className="la-recap" aria-label="Your three buttons">
        {outro.recap.map((r) => (
          <li key={r.response} className={`la-recap-item la-recap--${r.response}`}>
            <span className="la-answer-icon" aria-hidden="true">
              <Icon name={r.response} size={22} />
            </span>
            <span className="la-recap-label">{r.label}</span>
            <span className="la-recap-line">{r.line}</span>
            <span className="la-recap-keys">
              Keys{' '}
              {r.keys.map((k, i) => (
                <span key={k}>
                  {i > 0 && ' '}
                  <kbd>{k}</kbd>
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <ul className="la-outro-points">
        {outro.points.map((p) => (
          <li key={p}>
            <Icon name="check" size={16} /> <span>{p}</span>
          </li>
        ))}
      </ul>
      <div className="la-card-actions">
        <button
          ref={ref}
          type="button"
          className="la-btn la-btn-primary la-btn-big"
          data-la-action="start-game"
          onClick={onStartGame}
        >
          Start game <Icon name="arrow" size={18} />
        </button>
        <button
          type="button"
          className="la-btn"
          data-la-action="practice"
          aria-disabled={practiceReady ? undefined : 'true'}
          onClick={() => practiceReady && onPractice()}
        >
          <Icon name="leaf" size={18} /> Practice
        </button>
      </div>
    </section>
  );
}

/** The coach's line for the phase on screen. */
function coachText(state, steps) {
  const { phase, feedback, index } = state;
  const step = steps[index] ?? {};
  if (phase === 'ack' && feedback?.correct) return { text: step.right || 'Right!', good: true };
  if (phase === 'review') {
    return { text: step.wrong || 'Not quite. Compare the two, then go on.', good: false };
  }
  return { text: step.coach, good: false };
}

function Coach({ game, steps }) {
  const { state } = game;
  const { phase, index } = state;
  const step = steps[index] ?? {};
  const nextRef = useRef(null);
  const holding = phase === 'ack';
  useEffect(() => {
    if (!holding || !state.armed) return undefined;
    const frame = requestAnimationFrame(() => nextRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [holding, state.armed]);

  const { text, good } = coachText(state, steps);
  const current = Math.max(
    0,
    LESSONS.findIndex((l) => l.concept === step.concept)
  );
  return (
    <div className={`la-coach la-coach--${step.concept ?? 'new'} is-${step.kind ?? 'mix'}`}>
      <ol className="la-lessons" aria-label="Lessons">
        {LESSONS.map((l, i) => {
          const status = i < current ? 'done' : i === current ? 'now' : 'todo';
          return (
            <li key={l.concept} className={`la-lesson is-${status} la-lesson--${l.concept}`}>
              <span className="la-lesson-dot" aria-hidden="true">
                {status === 'done' ? <Icon name="check" size={12} /> : i + 1}
              </span>
              <span className="la-lesson-name">{l.label}</span>
              {status === 'now' && <span className="la-sr-only"> (current lesson)</span>}
            </li>
          );
        })}
      </ol>
      <div className="la-coach-body">
        <p className="la-coach-step">
          {PILL[step.kind] ?? 'Keep going'} · {Math.min(index + 1, steps.length)} of {steps.length}
        </p>
        <p id="la-coach-text" className={`la-coach-text${good ? ' is-good' : ''}`}>
          {text}
        </p>
      </div>
      {holding && (
        <button
          ref={nextRef}
          type="button"
          className="la-btn la-btn-primary la-coach-next"
          data-la-action="tutorial-next"
          aria-disabled={state.armed ? undefined : 'true'}
          aria-describedby="la-coach-text"
          onClick={() => state.armed && game.proceed()}
        >
          Next <Icon name="arrow" size={18} />
        </button>
      )}
    </div>
  );
}

/**
 * The tutorial (under 90 s, skippable): eight scripted creatures from tutorial.js in the game
 * shell, one lesson at a time (New, then Seen with the original beside it, then Lookalike with
 * the changed part ringed), each with a spotlight on the right button and a "your turn" item,
 * then a recap of the three buttons with Start game and Practice.
 */
export default function LookalikesTutorial({ onStartGame, onPractice, onQuit, practiceReady }) {
  const script = useMemo(() => readScript(), []);
  const total = script.items.length;
  return (
    <LookalikesGame
      mode="tutorial"
      tutorialItems={script.items}
      onQuit={onQuit}
      renderIntro={(game) => <TutorialIntro game={game} script={script} />}
      renderOver={() => (
        <InTheGame
          outro={script.outro}
          onStartGame={onStartGame}
          onPractice={onPractice}
          practiceReady={practiceReady}
        />
      )}
      coach={(game) =>
        game.state.phase === 'levelIntro' || game.state.phase === 'over' ? null : (
          <Coach game={game} steps={script.steps} />
        )
      }
      hud={(game) => ({
        title: 'Tutorial',
        subtitle: 'Learn the three answers',
        progress:
          game.state.phase === 'over'
            ? null
            : {
                done: game.state.phase === 'levelIntro' ? 0 : game.state.index + 1,
                total,
                label: 'Creature',
              },
        extra:
          game.state.phase === 'over' ? null : (
            <HudButton icon="skip" label="Skip" action="tutorial-skip" onClick={game.skip} />
          ),
      })}
      announce={(game) => {
        const { phase } = game.state;
        if (phase === 'levelIntro' || phase === 'over' || phase === 'gap') return null;
        const { text } = coachText(game.state, script.steps);
        return phase === 'showing' ? `Creature ${game.state.index + 1} of ${total}. ${text}` : text;
      }}
      pair={(game) => {
        const { phase, index } = game.state;
        const step = script.steps[index];
        if (!step?.reference || (phase !== 'showing' && phase !== 'ack')) return null;
        const item = script.items[step.reference - 1];
        return item ? { item, rings: step.changed, relation: step.compare } : null;
      }}
      spotlight={(game) => script.steps[game.state.index]?.spotlight ?? null}
      reviewAction="tutorial-next"
      reviewContinueLabel="Next"
    />
  );
}
