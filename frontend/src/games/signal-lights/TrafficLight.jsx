import { LAMPS } from './palette.js';

// One traffic light hanging from the cable: stop on top, slow in the middle, go below, so the
// lit lamp's position gives the answer whatever colours the player picked. `lit` is a lamp name,
// 'all', or null for off; `target` draws the outline. Colours come from the --sl-* variables (paletteStyle).
export default function TrafficLight({ lit, target = false, label }) {
  return (
    <div className={`sl-light ${target ? 'sl-target' : ''}`} role="img" aria-label={label}>
      <span className="sl-hanger" aria-hidden="true" />
      <div className="sl-housing" aria-hidden="true">
        {LAMPS.map((lamp) => (
          <span
            key={lamp}
            className={`sl-lamp sl-lamp-${lamp} ${lit === lamp || lit === 'all' ? 'sl-on' : ''}`}
          />
        ))}
      </div>
      <span className="sl-marker" aria-hidden="true">
        {target ? '▲' : ''}
      </span>
    </div>
  );
}
