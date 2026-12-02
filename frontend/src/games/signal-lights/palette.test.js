import { describe, expect, it } from '@jest/globals';
import {
  COLOURS,
  DEFAULT_PALETTE,
  LAMPS,
  PRESETS,
  chooseColour,
  isValidPalette,
  loadPalette,
  paletteStyle,
  savePalette,
  tooSimilar,
} from './palette.js';

function fakeStorage() {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
  };
}

describe('Signal Lights palette', () => {
  it('starts with red, yellow and green', () => {
    expect(DEFAULT_PALETTE).toEqual({ stop: 'red', slow: 'yellow', go: 'green' });
  });

  it.each(PRESETS)('$name uses three colours that are easy to tell apart', ({ palette }) => {
    expect(isValidPalette(palette)).toBe(true);
  });

  it('rejects missing, unknown, repeated and look-alike colours', () => {
    expect(isValidPalette(null)).toBe(false);
    expect(isValidPalette({ stop: 'red', go: 'green' })).toBe(false);
    expect(isValidPalette({ ...DEFAULT_PALETTE, go: 'beige' })).toBe(false);
    expect(isValidPalette({ ...DEFAULT_PALETTE, go: 'red' })).toBe(false);
    for (const [a, b] of [
      ['yellow', 'lime'],
      ['blue', 'purple'],
      ['red', 'orange'],
      ['red', 'pink'],
      ['orange', 'yellow'],
    ]) {
      expect(tooSimilar(a, b)).toBe(true);
    }
    expect(isValidPalette({ ...DEFAULT_PALETTE, go: 'lime' })).toBe(false);
  });

  it('sets one lamp, or swaps two when the colour is already used', () => {
    expect(chooseColour(DEFAULT_PALETTE, 'go', 'blue')).toEqual({
      stop: 'red',
      slow: 'yellow',
      go: 'blue',
    });
    expect(chooseColour(DEFAULT_PALETTE, 'go', 'red')).toEqual({
      stop: 'green',
      slow: 'yellow',
      go: 'red',
    });
    expect(chooseColour(DEFAULT_PALETTE, 'go', 'lime')).toBeNull();
  });

  it('leaves every lamp a real choice from the standard colours', () => {
    for (const lamp of LAMPS) {
      const open = COLOURS.filter((item) => chooseColour(DEFAULT_PALETTE, lamp, item.id));
      expect(open.length).toBeGreaterThanOrEqual(5);
    }
  });

  it('remembers colours per player and falls back when storage is bad', () => {
    const storage = fakeStorage();
    const candy = PRESETS[1].palette;
    savePalette(1, candy, storage);
    expect(loadPalette(1, storage)).toEqual(candy);
    expect(loadPalette(2, storage)).toEqual(DEFAULT_PALETTE);
    storage.setItem('signal-lights-palette-1', '{not json');
    expect(loadPalette(1, storage)).toEqual(DEFAULT_PALETTE);
    expect(loadPalette(1, undefined)).toEqual(DEFAULT_PALETTE);
    expect(() => savePalette(1, candy, null)).not.toThrow();
  });

  it('exposes the colours as CSS variables', () => {
    expect(paletteStyle(DEFAULT_PALETTE)).toEqual({
      '--sl-stop': '#ff4d4f',
      '--sl-slow': '#ffd43b',
      '--sl-go': '#40c057',
    });
  });
});
