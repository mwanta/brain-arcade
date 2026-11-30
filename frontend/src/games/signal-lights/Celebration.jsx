import Car from './Car.jsx';
import StreetScene from './StreetScene.jsx';
import TrafficLight from './TrafficLight.jsx';
import { celebrationFor } from './celebration.js';
import { LAMPS } from './palette.js';

const ARROWS = ['←', '↓', '→'];

// The level-passed scene: the lights change to go one after another, the car drives off and
// lamp-coloured confetti falls. It plays once, and the buttons below never wait for it.
export default function Celebration({ levelNumber, totalLevels, errorCount }) {
  const show = celebrationFor(levelNumber, totalLevels, errorCount);
  return (
    <div className="sl-celebration">
      <div className="sl-cheer-sign">
        <h2>{show.title}</h2>
        <p>{show.message}</p>
      </div>
      <div className="sl-cheer-stage" aria-hidden="true">
        <StreetScene
          className="sl-scene-cheer"
          road={Array.from({ length: show.cars }, (_, i) => (
            <span
              key={i}
              className="sl-getaway"
              style={{ '--i': i, '--sl-car': `var(--sl-${LAMPS.at(-1 - i)})` }}
            >
              <Car />
            </span>
          ))}
        >
          {Array.from({ length: show.lights }, (_, i) => (
            <span
              key={i}
              className="sl-wave"
              style={{ '--delay': `${Math.min(0.15, 0.9 / show.lights) * i}s` }}
            >
              <TrafficLight lit="go" />
            </span>
          ))}
        </StreetScene>
        <div className="sl-confetti">
          {Array.from({ length: show.confetti }, (_, i) => (
            <span
              key={i}
              className={`sl-confetti-${LAMPS[i % 3]}`}
              style={{
                left: `${(i * 37 + 4) % 98}%`,
                '--delay': `${1 + ((i * 13) % 20) / 20}s`,
                '--drift': `${((i * 29) % 60) - 30}px`,
              }}
            >
              {i % 2 ? ARROWS[i % 3] : ''}
            </span>
          ))}
        </div>
      </div>
      {show.perfect && <p className="sl-all-clear">All clear: no errors!</p>}
    </div>
  );
}
