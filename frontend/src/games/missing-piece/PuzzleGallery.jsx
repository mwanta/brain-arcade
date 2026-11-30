import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { describeCell } from './attributes.js';
import { generateLevelPuzzles } from './generator.js';
import { ruleLines } from './rules.js';
import { readLevelRules } from './settings.js';
import { consistentOptions, solvePuzzle } from './solver.js';
import OptionTray from './OptionTray.jsx';
import PuzzleBoard from './PuzzleBoard.jsx';
import './missingPiece.css';

// The catalog's level table (seed.sql), so the gallery runs without the backend.
// [level, time_limit, max_errors, trial_count, rule_count, rule_kinds, option_count]
const LEVEL_TABLE = [
  [1, 20000, 1, 3, 1, 1, 4],
  [2, 20000, 1, 3, 1, 2, 4],
  [3, 25000, 1, 3, 2, 1, 8],
  [4, 30000, 1, 3, 2, 2, 8],
  [5, 30000, 1, 3, 2, 3, 8],
  [6, 35000, 1, 3, 3, 1, 8],
  [7, 40000, 1, 3, 3, 2, 8],
  [8, 40000, 1, 3, 3, 3, 8],
  [9, 45000, 1, 3, 4, 2, 8],
  [10, 45000, 1, 3, 4, 3, 8],
];

function levelRulesFor(levelNumber) {
  const row = LEVEL_TABLE.find(([n]) => n === levelNumber) ?? LEVEL_TABLE[0];
  const [n, timeLimit, maxErrors, trialCount, ruleCount, ruleKinds, optionCount] = row;
  return readLevelRules({
    level_id: 26 + n,
    game_id: 5,
    level_number: n,
    settings: {
      time_limit: timeLimit,
      max_errors: maxErrors,
      trial_count: trialCount,
      rule_count: ruleCount,
      rule_kinds: ruleKinds,
      option_count: optionCount,
    },
  });
}

// The gallery ships only in test-hook builds, so its few styles live here, not in
// missingPiece.css.
const GALLERY_CSS = `
.mp-gallery h1 { font-size: 1.2rem; }
.mp-gallery-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(420px, 1fr));
  gap: 16px; margin: 0; padding: 0; list-style: none; }
.mp-gallery-item { container-type: inline-size; padding: 12px; background: var(--surface);
  border: 1px solid var(--border); border-radius: 12px; }
.mp-gallery-meta, .mp-gallery-text { margin: 0.4rem 0; font-size: 0.85rem; }
.mp-gallery .mp-stage { --mp-board: 240px; --mp-tile: 56px; --mp-gap: 8px; animation: none; }
.mp-gallery .mp-option-key { display: none; }
`;

const intParam = (params, name, fallback, min, max) => {
  const n = Number.parseInt(params.get(name) ?? '', 10);
  return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

/**
 * Test-hook page (/dev/missing-piece-gallery?level=&seed=&count=): `count` generated puzzles for
 * one level and seed, each with its answer shown, the solver's verdict and the explanation.
 * With seed = a run seed, the first three are that run's puzzles for the level.
 */
export default function PuzzleGallery() {
  const [params] = useSearchParams();
  const levelNumber = intParam(params, 'level', 1, 1, 10);
  const seed = intParam(params, 'seed', 1, 0, 2 ** 31 - 1);
  const count = intParam(params, 'count', 6, 1, 60);

  const { puzzles, error } = useMemo(() => {
    try {
      const rules = levelRulesFor(levelNumber);
      return { puzzles: generateLevelPuzzles({ ...rules, trialCount: count }, seed), error: null };
    } catch (e) {
      return { puzzles: [], error: e };
    }
  }, [levelNumber, seed, count]);

  return (
    <section
      className="mp-page mp-gallery"
      data-mp-gallery-level={levelNumber}
      data-mp-gallery-seed={seed}
    >
      <style>{GALLERY_CSS}</style>
      <h1>
        Missing Piece gallery: level {levelNumber}, seed {seed}
      </h1>
      {error && (
        <p className="error" role="alert" data-mp-gallery-error="">
          {error.message}
        </p>
      )}
      <ol className="mp-gallery-list">
        {puzzles.map((puzzle, i) => {
          const solved = solvePuzzle(puzzle.cells.slice(0, 8));
          const consistent = consistentOptions(puzzle);
          const ok =
            solved.unique && consistent.length === 1 && consistent[0] === puzzle.answerIndex;
          return (
            <li
              key={puzzle.id}
              className="mp-gallery-item"
              data-mp-gallery-item={i}
              data-mp-puzzle-id={puzzle.id}
              data-mp-answer-index={puzzle.answerIndex}
              data-mp-unique={ok ? 'true' : 'false'}
            >
              <p className="mp-gallery-meta">
                #{i + 1} · {puzzle.id} · answer {puzzle.answerIndex + 1} ·{' '}
                {ok ? 'unique' : 'NOT UNIQUE'}
              </p>
              <div className="mp-stage mp-stage--fixed" data-count={puzzle.options.length}>
                <div className="mp-board-wrap">
                  <PuzzleBoard puzzle={puzzle} reveal="answer" />
                </div>
                <div className="mp-side">
                  <OptionTray
                    options={puzzle.options}
                    onPick={() => {}}
                    locked
                    marks={{ [puzzle.answerIndex]: 'answer' }}
                  />
                </div>
              </div>
              <p className="mp-gallery-text">{puzzle.explanation}</p>
              <ul className="mp-gallery-text">
                {ruleLines(puzzle).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <p className="mp-gallery-text muted">Answer: {describeCell(puzzle.cells[8])}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
