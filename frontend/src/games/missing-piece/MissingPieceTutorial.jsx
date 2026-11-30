import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { publishState } from './devHooks.js';
import { TUTORIAL_STEPS } from './tutorial.js';
import { isTypingTarget, moveOptionFocus, optionIndexForKey } from './useMissingPieceGame.js';
import Icon from './Icons.jsx';
import OptionTray from './OptionTray.jsx';
import PuzzleBoard, { slideIntoSlot, useSlideGeometry } from './PuzzleBoard.jsx';
import './missingPiece.css';

const NO_PROGRESS = { solved: false, wrong: [] };

// Icons for the bullet lines of the step without a puzzle, in order: the time bar, mistakes,
// new rules, practice.
const CARD_ICONS = ['timer', 'cross', 'sparkle', 'bulb'];

// The step without a puzzle as bullet lines: its ruleLines, or else its body's sentences.
const cardLines = (step) =>
  step.ruleLines.length ? step.ruleLines : step.body.split(/(?<=\.)\s+/).filter(Boolean);

/**
 * How to play: hand-made example puzzles to solve (pick an option by click or keys 1–8), then a
 * card about the real game. Wrong picks show the step's hint; a right pick slides into the grid
 * and lists the rules.
 */
export default function MissingPieceTutorial() {
  const [step, setStep] = useState(0);
  const [progress, setProgress] = useState({}); // step index -> { solved, wrong: number[] }
  const [justSolved, setJustSolved] = useState(null); // step whose piece should slide in
  const rootRef = useRef(null);
  const last = TUTORIAL_STEPS.length - 1;
  const current = TUTORIAL_STEPS[step];
  const { puzzle } = current;
  const status = progress[step] ?? NO_PROGRESS;

  // The latest step and progress for the keydown listener, which is attached once.
  const live = useRef({ step, status });
  live.current = { step, status };

  function pick(index) {
    const at = live.current.step;
    const p = TUTORIAL_STEPS[at].puzzle;
    if (!p || live.current.status.solved || index >= p.options.length) return;
    const right = index === p.answerIndex;
    setProgress((all) => {
      const now = all[at] ?? NO_PROGRESS;
      if (now.solved || now.wrong.includes(index)) return all;
      const next = right ? { ...now, solved: true } : { ...now, wrong: [...now.wrong, index] };
      return { ...all, [at]: next };
    });
    if (right) setJustSolved(at);
  }
  const pickRef = useRef(pick);
  pickRef.current = pick;

  // Rects for the slide-in, measured while the step's puzzle is open.
  const geometry = useSlideGeometry(rootRef, Boolean(puzzle) && !status.solved, step);
  useLayoutEffect(() => {
    if (justSolved === step && puzzle) {
      slideIntoSlot(rootRef.current, puzzle.answerIndex, geometry.current);
      setJustSolved(null);
    }
  }, [justSolved, step, puzzle, geometry]);

  useEffect(() => {
    publishState({ mode: 'tutorial', phase: 'tutorial', puzzleIndex: step, puzzle });
  }, [step, puzzle]);
  useEffect(() => () => publishState(null), []);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) {
        return;
      }
      const index = optionIndexForKey(e);
      if (index >= 0) {
        if (!e.repeat) pickRef.current(index);
        return;
      }
      const tray = rootRef.current?.querySelector('.mp-tray');
      if (
        e.key.startsWith('Arrow') &&
        tray?.contains(document.activeElement) &&
        moveOptionFocus(tray, e.key)
      ) {
        e.preventDefault();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const marks = {};
  if (puzzle) {
    if (status.solved) {
      puzzle.options.forEach((_, i) => {
        marks[i] = 'dim';
      });
      marks[puzzle.answerIndex] = 'taken';
    } else {
      status.wrong.forEach((i) => {
        marks[i] = 'wrong';
      });
    }
  }

  let message = null;
  if (puzzle && status.solved) {
    message = (
      <div className="mp-tut-msg mp-tut-msg--correct">
        <p className="mp-tut-msg-title">
          <Icon name="check" size={18} /> That&apos;s it!
        </p>
        <ul className="mp-rule-lines">
          {current.ruleLines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
    );
  } else if (puzzle && status.wrong.length > 0) {
    message = (
      <div className="mp-tut-msg mp-tut-msg--wrong">
        <p className="mp-tut-msg-title">
          <Icon name="cross" size={18} /> Not that one. Try again.
        </p>
        <p>{current.hint}</p>
      </div>
    );
  } else if (puzzle) {
    message = (
      <p className="mp-tut-msg mp-tut-msg--idle">
        Pick the piece that completes the grid: click it or press its number.
      </p>
    );
  }

  return (
    <div ref={rootRef} className="mp-tutorial" data-mp-phase="tutorial">
      <div className="mp-tut-top">
        <h2 className="mp-tut-heading">How to play</h2>
        <p className="mp-tut-count">
          Step {step + 1} of {TUTORIAL_STEPS.length}
        </p>
        <ol className="mp-tut-dots" aria-hidden="true">
          {TUTORIAL_STEPS.map((s, i) => (
            <li
              key={s.id}
              className={`mp-tut-dot${i === step ? ' mp-tut-dot--on' : ''}${
                progress[i]?.solved ? ' mp-tut-dot--done' : ''
              }`}
            />
          ))}
        </ol>
      </div>

      <div className={`mp-tut-body${puzzle ? '' : ' mp-tut-body--card'}`} key={current.id}>
        <div className="mp-tut-text">
          <h3 className="mp-tut-title">{current.title}</h3>
          {puzzle ? (
            <p className="mp-tut-copy">{current.body}</p>
          ) : (
            <>
              <ul className="mp-tut-list">
                {cardLines(current).map((line, i) => (
                  <li key={line}>
                    <span className="mp-tut-list-icon">
                      <Icon name={CARD_ICONS[i % CARD_ICONS.length]} size={18} />
                    </span>
                    {line}
                  </li>
                ))}
              </ul>
              {current.hint && <p className="mp-tut-tip">{current.hint}</p>}
            </>
          )}
        </div>
        {puzzle && (
          <div
            className="mp-stage mp-stage--fixed mp-stage--tutorial"
            data-count={puzzle.options.length}
          >
            <div className="mp-board-wrap">
              <PuzzleBoard puzzle={puzzle} reveal={status.solved ? 'correct' : null} />
            </div>
            <div className="mp-side">
              <OptionTray
                options={puzzle.options}
                onPick={pick}
                locked={status.solved}
                marks={marks}
              />
            </div>
          </div>
        )}
        {puzzle && (
          <div className="mp-tut-feedback" aria-live="polite">
            {message}
          </div>
        )}
      </div>

      <div className="mp-tut-nav">
        <button
          type="button"
          className="mp-secondary"
          data-mp-action="tutorial-back"
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0}
        >
          <Icon name="back" size={18} /> Back
        </button>
        <button
          type="button"
          className={status.solved || !puzzle ? 'mp-primary' : 'mp-secondary'}
          data-mp-action="tutorial-next"
          onClick={() => setStep((s) => Math.min(last, s + 1))}
          disabled={step === last}
        >
          Next <Icon name="arrow" size={18} />
        </button>
      </div>
    </div>
  );
}
