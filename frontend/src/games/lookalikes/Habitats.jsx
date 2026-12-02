import Icon from './Icons.jsx';

/**
 * The field guide's habitats: each level has one, which tints the shell, the intro card and
 * the trail. Colours are decoration only (never answer information): `hab` is a mid tone for
 * fills, `deep` a dark tone for text on paper, `wash` a pale tint, `desk` / `deskDeep` the
 * shell's background.
 */
export const HABITATS = {
  0: {
    name: 'Field guide',
    icon: 'book',
    hab: '#8fb98a',
    deep: '#2f5f3a',
    wash: '#e6f0dd',
    desk: '#f0eadb',
    deskDeep: '#e1d6bf',
  },
  1: {
    name: 'Meadow',
    icon: 'sprout',
    hab: '#7bb662',
    deep: '#2f6b2a',
    wash: '#e6f1da',
    desk: '#eaeed8',
    deskDeep: '#d8e2bd',
  },
  2: {
    name: 'Hedgerow',
    icon: 'leaf',
    hab: '#a3b83f',
    deep: '#566b12',
    wash: '#eef0cf',
    desk: '#eeeed3',
    deskDeep: '#dedfb4',
  },
  3: {
    name: 'Pond',
    icon: 'drop',
    hab: '#3fb0a8',
    deep: '#17625d',
    wash: '#d9f0ee',
    desk: '#dfebe5',
    deskDeep: '#c6dbd3',
  },
  4: {
    name: 'Woodland',
    icon: 'tree',
    hab: '#5f9a55',
    deep: '#285c2c',
    wash: '#dfeed9',
    desk: '#dee6d0',
    deskDeep: '#c6d4b4',
  },
  5: {
    name: 'Dunes',
    icon: 'sun',
    hab: '#e0b45a',
    deep: '#8a5a0f',
    wash: '#f8ecd0',
    desk: '#f2e7cb',
    deskDeep: '#e6d4a9',
  },
  6: {
    name: 'Marsh',
    icon: 'wave',
    hab: '#6fa595',
    deep: '#2b6556',
    wash: '#dcece6',
    desk: '#dfe8df',
    deskDeep: '#c7d8cd',
  },
  7: {
    name: 'Cliffs',
    icon: 'peak',
    hab: '#b58a73',
    deep: '#744430',
    wash: '#f0e3dc',
    desk: '#eadfd5',
    deskDeep: '#d9c8b7',
  },
  8: {
    name: 'Cavern',
    icon: 'moon',
    hab: '#9a86b8',
    deep: '#54437a',
    wash: '#e8e2f2',
    desk: '#e6e0ea',
    deskDeep: '#d2c8dd',
  },
  9: {
    name: 'Tundra',
    icon: 'snow',
    hab: '#7fb0dc',
    deep: '#2c5f8f',
    wash: '#dfeaf6',
    desk: '#e4e9ee',
    deskDeep: '#cbd6e3',
  },
  10: {
    name: 'Summit',
    icon: 'star',
    hab: '#e08a5f',
    deep: '#8f3d18',
    wash: '#fae3d6',
    desk: '#f0e0d4',
    deskDeep: '#e3c9b7',
  },
};

/** The habitat for a level number (the plain field-guide look for anything else). */
export const habitatFor = (levelNumber) => HABITATS[levelNumber] ?? HABITATS[0];

/** Inline custom properties that tint an element with a habitat. */
export function habitatStyle(levelNumber) {
  const h = habitatFor(levelNumber);
  return {
    '--la-hab': h.hab,
    '--la-hab-deep': h.deep,
    '--la-hab-wash': h.wash,
    '--la-desk': h.desk,
    '--la-desk-deep': h.deskDeep,
  };
}

/** A small "icon + habitat name" chip. */
export function HabitatChip({ levelNumber, className = '' }) {
  const h = habitatFor(levelNumber);
  return (
    <span className={`la-habitat-chip ${className}`} style={habitatStyle(levelNumber)}>
      <Icon name={h.icon} size={14} /> {h.name}
    </span>
  );
}

const WORDS = {
  passed: 'cleared',
  missed: 'missed',
  current: 'up next',
  todo: 'not reached',
};

// Node positions on a gentle S-shaped trail, as percentages of the trail's box.
function trailPoints(count) {
  return Array.from({ length: count }, (_, i) => ({
    x: count === 1 ? 50 : 5 + (i * 90) / (count - 1),
    y: 50 + Math.sin(i * 1.25 + 0.4) * 27,
  }));
}

function trailPath(points) {
  return points
    .map((p, i) => {
      if (i === 0) return `M ${p.x} ${p.y}`;
      const q = points[i - 1];
      const mid = (p.x + q.x) / 2;
      return `C ${mid} ${q.y}, ${mid} ${p.y}, ${p.x} ${p.y}`;
    })
    .join(' ');
}

/**
 * A trail-style map of the levels: a winding dotted path with one stop per level.
 *
 * @param {{ count: number, statusOf: (levelNumber: number) => 'passed' | 'missed' | 'current'
 *   | 'todo', compact?: boolean }} props
 */
export function LevelTrail({ count, statusOf, compact = false }) {
  const points = trailPoints(count);
  const done = points.filter((_, i) => statusOf(i + 1) === 'passed').length;
  // The dotted path is drawn in two parts: the part walked (solid), then the rest.
  const walked = trailPath(points.slice(0, Math.max(1, done + 1)));
  return (
    <div className={`la-trail${compact ? ' is-compact' : ''}`}>
      <svg
        className="la-trail-svg"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <path className="la-trail-rest" d={trailPath(points)} vectorEffect="non-scaling-stroke" />
        {done > 0 && (
          <path className="la-trail-walked" d={walked} vectorEffect="non-scaling-stroke" />
        )}
      </svg>
      <ol className="la-trail-stops" aria-label="Levels">
        {points.map((p, i) => {
          const n = i + 1;
          const status = statusOf(n);
          return (
            <li
              key={n}
              className={`la-stop is-${status}`}
              style={{ left: `${p.x}%`, top: `${p.y}%`, '--la-stop-hab': habitatFor(n).hab }}
            >
              <span className="la-stop-mark" aria-hidden="true">
                {status === 'passed' && <Icon name="check" size={14} />}
                {status === 'missed' && <Icon name="cross" size={14} />}
                {(status === 'current' || status === 'todo') &&
                  (n === count && status === 'todo' ? <Icon name="flag" size={13} /> : n)}
              </span>
              <span className="la-sr-only">
                Level {n}, {habitatFor(n).name}: {WORDS[status]}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** A wax-seal style rosette with a number or icon in the middle. */
export function Seal({ children, tone = 'good' }) {
  return (
    <span className={`la-seal la-seal--${tone}`} aria-hidden="true">
      <svg viewBox="0 0 100 100" focusable="false">
        <circle className="la-seal-edge" cx="50" cy="50" r="44" />
        <circle className="la-seal-disc" cx="50" cy="50" r="37" />
        <circle className="la-seal-ring" cx="50" cy="50" r="31" />
      </svg>
      <span className="la-seal-inner">{children}</span>
    </span>
  );
}
