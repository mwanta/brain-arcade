import { useState } from 'react';
import TrafficLight from './TrafficLight.jsx';
import {
  COLOURS,
  DEFAULT_PALETTE,
  LAMPS,
  PRESETS,
  chooseColour,
  colour,
  paletteStyle,
  samePalette,
} from './palette.js';

const LAMP_INFO = {
  stop: { title: 'Top light', hint: '← Left arrow' },
  slow: { title: 'Middle light', hint: '↓ Down arrow' },
  go: { title: 'Bottom light', hint: '→ Right arrow' },
};

// The dashboard for picking the lamps' colours: ready-made sets, or one lamp at a time.
export default function ColourStudio({ palette, onChange, disabled }) {
  const [lamp, setLamp] = useState('stop');

  return (
    <fieldset className="sl-studio" disabled={disabled}>
      <legend>Choose your lights</legend>

      <div className="sl-presets" role="group" aria-label="Colour sets">
        {PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            className="sl-preset"
            style={paletteStyle(preset.palette)}
            aria-pressed={samePalette(preset.palette, palette)}
            onClick={() => onChange(preset.palette)}
          >
            <TrafficLight lit="all" label="" />
            <span>{preset.name}</span>
          </button>
        ))}
      </div>

      <div className="sl-mixer">
        <div className="sl-lamp-picker" role="group" aria-label="Light to change">
          {LAMPS.map((item) => (
            <button
              key={item}
              type="button"
              className="sl-lamp-choice"
              aria-pressed={item === lamp}
              aria-label={`${LAMP_INFO[item].title}: ${colour(palette[item]).name}`}
              onClick={() => setLamp(item)}
            >
              <span className={`sl-lamp sl-lamp-${item} sl-on`} aria-hidden="true" />
              <span className="sl-lamp-text">
                <strong>{LAMP_INFO[item].title}</strong>
                <span>{LAMP_INFO[item].hint}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="sl-swatch-panel">
          <p>
            Colour for the <strong>{LAMP_INFO[lamp].title.toLowerCase()}</strong>
          </p>
          <div className="sl-swatches" role="group" aria-label="Colours">
            {COLOURS.map((item) => {
              const next = chooseColour(palette, lamp, item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  className="sl-swatch"
                  style={{ '--sl-swatch': item.hex }}
                  aria-pressed={palette[lamp] === item.id}
                  disabled={!next}
                  onClick={() => onChange(next)}
                >
                  <span className="sl-swatch-dot" aria-hidden="true">
                    {palette[lamp] === item.id ? '✓' : ''}
                  </span>
                  {item.name}
                </button>
              );
            })}
          </div>
          <p className="sl-studio-note">
            Faded colours look too much like another of your lights. Choosing a colour you already
            use swaps the two.
          </p>
        </div>
      </div>

      <button
        type="button"
        className="ghost sl-reset"
        disabled={samePalette(palette, DEFAULT_PALETTE)}
        onClick={() => onChange(DEFAULT_PALETTE)}
      >
        Back to standard colours
      </button>
    </fieldset>
  );
}
