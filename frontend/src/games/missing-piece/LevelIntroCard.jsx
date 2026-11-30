import { useEffect, useRef } from 'react';
import Icon from './Icons.jsx';
import Piece from './Piece.jsx';

const KIND_NAMES = { P: 'progression', D: 'distribution', A: 'arithmetic' };
export const kindName = (kind) => KIND_NAMES[kind] ?? kind;

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const HEADLINES = [
  'One rule shapes every grid.',
  'Two rules at once. Check each feature.',
  'Three rules at once. Take it one feature at a time.',
  'Four rules at once. Check every feature.',
];

const base = { shape: 0, count: 1, size: 1, shade: 2, rotation: 0 };

// The first time a rule kind appears, the intro card explains it with a tiny example row.
const NEW_RULES = {
  distribution: {
    title: 'Same three, new order',
    text: 'Each row holds the same three values, shuffled. Here every row has a triangle, a dome and a house.',
    cells: [
      { ...base, shape: 0 },
      { ...base, shape: 2 },
      { ...base, shape: 4 },
    ],
    joins: ['', ''],
  },
  arithmetic: {
    title: 'Add or take away',
    text: 'The number of shapes in the third box is the first plus the second, or the first minus the second.',
    cells: [
      { ...base, count: 1, size: 0 },
      { ...base, count: 2, size: 0 },
      { ...base, count: 3, size: 0 },
    ],
    joins: ['+', '='],
  },
};

/** The kinds this level uses that no earlier level did (only the ones with an explainer). */
export function newKinds(levels, levelIndex) {
  const seen = new Set(levels.slice(0, levelIndex).flatMap((l) => l.mix.map(kindName)));
  return [...new Set(levels[levelIndex].mix.map(kindName))].filter(
    (k) => !seen.has(k) && NEW_RULES[k]
  );
}

function NewRule({ kind }) {
  const rule = NEW_RULES[kind];
  return (
    <div className="mp-newrule">
      <p className="mp-newrule-tag">
        <Icon name="sparkle" size={16} /> New rule
      </p>
      <div className="mp-newrule-body">
        <div className="mp-newrule-row" aria-hidden="true">
          {rule.cells.map((cell, i) => (
            <span key={i} className="mp-newrule-item">
              <span className="mp-mini-cell">
                <Piece cell={cell} />
              </span>
              {i < 2 && rule.joins[i] && <span className="mp-newrule-join">{rule.joins[i]}</span>}
            </span>
          ))}
        </div>
        <div>
          <h3>{rule.title}</h3>
          <p>{rule.text}</p>
        </div>
      </div>
    </div>
  );
}

/**
 * The card before a level: what is in it, any new rule, and the button that starts it. In
 * practice it also picks the level.
 */
export default function LevelIntroCard({ levels, levelIndex, mode, onBegin, onChangeLevel }) {
  const level = levels[levelIndex];
  const practice = mode === 'practice';
  const beginRef = useRef(null);
  // Focus the start button when the card appears (not on practice level changes), in its first
  // frame rather than in the commit, which would force a layout.
  useEffect(() => {
    const frame = requestAnimationFrame(() => beginRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);

  const chips = [
    plural(level.ruleCount, 'rule'),
    `${level.optionCount} choices`,
    ...(practice
      ? ['Untimed']
      : [
          plural(level.trialCount, 'puzzle'),
          `${Math.round(level.timeLimit / 1000)} s each`,
          `${plural(level.maxErrors, 'mistake')} allowed`,
        ]),
  ];
  const fresh = newKinds(levels, levelIndex);

  return (
    <div className="mp-card mp-intro">
      <p className="eyebrow-dark">
        {practice ? 'Practice' : levelIndex === 0 ? 'First up' : 'Up next'}
      </p>
      <h2 className="mp-card-title">
        Level {level.levelNumber}
        {!practice && <span className="mp-card-of"> of {levels.length}</span>}
      </h2>
      <p className="mp-card-lede">{HEADLINES[Math.min(level.ruleCount, 4) - 1]}</p>
      <ul className="mp-chips" aria-label="Level details">
        {chips.map((c) => (
          <li key={c} className="mp-chip">
            {c}
          </li>
        ))}
      </ul>
      {fresh.map((k) => (
        <NewRule key={k} kind={k} />
      ))}
      {practice && (
        <div className="mp-level-picker" role="group" aria-label="Practice level">
          {levels.map((l, i) => (
            <button
              key={l.levelNumber}
              type="button"
              className="mp-level-pick"
              aria-pressed={i === levelIndex}
              aria-label={`Level ${l.levelNumber}`}
              onClick={() => onChangeLevel(i)}
            >
              {l.levelNumber}
            </button>
          ))}
        </div>
      )}
      <p className="mp-card-note">
        <Icon name="timer" size={16} />
        {practice
          ? 'No timer and nothing is saved. Take as long as you like.'
          : 'Each puzzle is timed, and the time limit is part of the test.'}
      </p>
      <button
        ref={beginRef}
        type="button"
        className="mp-primary"
        data-mp-action="begin-level"
        onClick={onBegin}
      >
        {practice ? 'Start practice' : 'Begin level'}
        <Icon name="arrow" size={18} />
      </button>
    </div>
  );
}
