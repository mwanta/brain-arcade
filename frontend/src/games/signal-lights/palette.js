// The colours a player can give the three lamps. Only looks change: the game's answers are
// the lamps themselves ('stop' on top, 'slow' in the middle, 'go' below), so scores don't depend on the names here.
export const LAMPS = ['stop', 'slow', 'go'];

export const COLOURS = [
  { id: 'red', name: 'Red', hex: '#ff4d4f' },
  { id: 'orange', name: 'Orange', hex: '#ff922b' },
  { id: 'yellow', name: 'Yellow', hex: '#ffd43b' },
  { id: 'lime', name: 'Lime', hex: '#b2f03c' },
  { id: 'green', name: 'Green', hex: '#40c057' },
  { id: 'teal', name: 'Teal', hex: '#2ee6d6' },
  { id: 'blue', name: 'Blue', hex: '#4d8dff' },
  { id: 'purple', name: 'Purple', hex: '#a05cff' },
  { id: 'pink', name: 'Pink', hex: '#ff7ac6' },
];

export const PRESETS = [
  { name: 'Classic', palette: { stop: 'red', slow: 'yellow', go: 'green' } },
  { name: 'Candy', palette: { stop: 'pink', slow: 'yellow', go: 'purple' } },
  { name: 'Beach', palette: { stop: 'teal', slow: 'yellow', go: 'blue' } },
  { name: 'Sunset', palette: { stop: 'orange', slow: 'pink', go: 'purple' } },
  { name: 'Neon', palette: { stop: 'pink', slow: 'lime', go: 'blue' } },
  { name: 'High contrast', palette: { stop: 'orange', slow: 'lime', go: 'blue' } },
];

export const DEFAULT_PALETTE = PRESETS[0].palette;

// Smallest OKLab distance allowed between two lamps. Closer pairs would make the game harder
// for players who pick them, and scores are compared across players.
const MIN_DISTANCE = 0.16;

export function colour(id) {
  return COLOURS.find((item) => item.id === id);
}

function toOklab(hex) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function tooSimilar(idA, idB) {
  const a = toOklab(colour(idA).hex);
  const b = toOklab(colour(idB).hex);
  return Math.hypot(...a.map((value, i) => value - b[i])) < MIN_DISTANCE;
}

export function isValidPalette(palette) {
  return (
    palette !== null &&
    typeof palette === 'object' &&
    LAMPS.every((lamp) => colour(palette[lamp])) &&
    LAMPS.every((a, i) => LAMPS.slice(i + 1).every((b) => !tooSimilar(palette[a], palette[b])))
  );
}

// Gives `lamp` the colour. If another lamp already has it, the two lamps swap. Returns null
// when the result would have two lamps that look too alike.
export function chooseColour(palette, lamp, id) {
  const next = { ...palette, [lamp]: id };
  const other = LAMPS.find((item) => item !== lamp && palette[item] === id);
  if (other) next[other] = palette[lamp];
  return isValidPalette(next) ? next : null;
}

export function samePalette(a, b) {
  return LAMPS.every((lamp) => a[lamp] === b[lamp]);
}

// The CSS variables signalLights.css paints the lamps and buttons with.
export function paletteStyle(palette) {
  return Object.fromEntries(LAMPS.map((lamp) => [`--sl-${lamp}`, colour(palette[lamp]).hex]));
}

// Remembered per player in this browser. Storage can be blocked, so failing just means the
// player gets the standard colours next time.
const storageKey = (playerId) => `signal-lights-palette-${playerId}`;

export function loadPalette(playerId, storage = globalThis.localStorage) {
  try {
    const saved = JSON.parse(storage.getItem(storageKey(playerId)));
    return isValidPalette(saved) ? saved : DEFAULT_PALETTE;
  } catch {
    return DEFAULT_PALETTE;
  }
}

export function savePalette(playerId, palette, storage = globalThis.localStorage) {
  try {
    storage.setItem(storageKey(playerId), JSON.stringify(palette));
  } catch {
    // See above.
  }
}
