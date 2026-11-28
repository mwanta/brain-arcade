import { useEffect, useState } from 'react';
import TileGrid from './TileGrid.jsx';
import { TUTORIAL_STEPS, demoFrames } from './tutorial.js';

// Loops one step's demo on a small board.
function Demo({ step }) {
  const [frames] = useState(() => demoFrames(step));
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const id = setTimeout(() => setIndex((i) => (i + 1) % frames.length), frames[index].ms);
    return () => clearTimeout(id);
  }, [index, frames]);
  const frame = frames[index];
  return (
    <div className="sr-demo">
      <p className="sr-demo-label" aria-hidden="true">
        {frame.label || ' '}
      </p>
      <TileGrid lit={frame.lit} tapped={frame.tapped} label="Example board" small />
    </div>
  );
}

// The how-to-play walkthrough, shown before the game like Drift's.
export default function MatrixTutorial({ onStart, startDisabled = false }) {
  const [step, setStep] = useState(0);
  const last = TUTORIAL_STEPS.length - 1;

  useEffect(() => {
    function onKeyDown(e) {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'ArrowLeft') setStep((s) => Math.max(0, s - 1));
      if (e.key === 'ArrowRight') setStep((s) => Math.min(last, s + 1));
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [last]);

  return (
    <div className="sr-tutorial">
      <Demo key={step} step={TUTORIAL_STEPS[step]} />
      <div className="sr-tutorial-side">
        <div className="sr-tutorial-panel">
          <h2>How to play</h2>
          <p className="sr-tutorial-count" aria-live="polite">
            Step {step + 1} of {TUTORIAL_STEPS.length}
          </p>
          <div className="sr-tutorial-dots" aria-hidden="true">
            {TUTORIAL_STEPS.map((s, i) => (
              <span key={s.title} className={i === step ? 'current' : ''} />
            ))}
          </div>
          <div className="sr-tutorial-slides">
            {TUTORIAL_STEPS.map((s, i) => (
              <div key={s.title} className={i === step ? '' : 'hidden'} aria-hidden={i !== step}>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
            ))}
          </div>
          <div className="button-row">
            <button
              type="button"
              className="secondary"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              disabled={step === 0}
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(last, s + 1))}
              disabled={step === last}
            >
              Next
            </button>
          </div>
        </div>
        <button
          type="button"
          className={`sr-start${step === last ? ' ready' : ''}`}
          onClick={onStart}
          disabled={startDisabled}
        >
          Start Game
        </button>
      </div>
    </div>
  );
}
