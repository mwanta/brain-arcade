// The how-to-play steps. Each one loops a short demo on the board: `show` is
// the pattern the game lights up, `tap` the taps the player makes back.
export const TUTORIAL_STEPS = [
  {
    title: 'Watch',
    text: 'One tile lights up. Remember where it was. Every tile has its own color.',
    show: [4],
    tap: [],
  },
  {
    title: 'Repeat',
    text: 'When the board is ready, tap the same tile.',
    show: [4],
    tap: [4],
  },
  {
    title: 'One more',
    text: 'The same tile lights up again, then a new one. Tap both, in the same order.',
    show: [4, 0],
    tap: [4, 0],
  },
  {
    title: 'Up to six',
    text: 'Every round adds one more tile to the pattern. Tap back all six tiles to pass the level.',
    show: [4, 0, 8, 2, 6, 1],
    tap: [4, 0, 8, 2, 6, 1],
  },
  {
    title: '10 levels',
    text: 'Each level starts a new pattern from one tile. Later levels flash faster and give you less time. One wrong tile, or running out of time, ends the game. Your score is the highest level passed.',
    show: [7, 3, 5],
    tap: [],
  },
];

// The demo as a timeline of frames: { lit, tapped, label, ms }.
export function demoFrames(step) {
  const frames = [{ lit: null, tapped: null, label: 'Watch…', ms: 700 }];
  for (const cell of step.show) {
    frames.push({ lit: cell, tapped: null, label: 'Watch…', ms: 550 });
    frames.push({ lit: null, tapped: null, label: 'Watch…', ms: 220 });
  }
  if (step.tap.length) {
    frames.push({ lit: null, tapped: null, label: 'Your turn', ms: 600 });
    for (const cell of step.tap) {
      frames.push({ lit: cell, tapped: cell, label: 'Your turn', ms: 400 });
      frames.push({ lit: null, tapped: null, label: 'Your turn', ms: 250 });
    }
  }
  frames.push({ lit: null, tapped: null, label: '', ms: 900 });
  return frames;
}
