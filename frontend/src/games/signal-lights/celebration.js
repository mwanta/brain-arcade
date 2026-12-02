// What the road sign says when a level is passed, and how big the celebration is.
const PRAISE = [
  'Engine started',
  'Smooth driving',
  'In the fast lane',
  'Cruising along',
  'Halfway down the road',
  'Eyes on the road',
  'Full speed ahead',
  'Rush hour hero',
  'Final stretch',
  'End of the road. You made it!',
];

export function celebrationFor(levelNumber, totalLevels, errorCount) {
  const last = levelNumber === totalLevels;
  return {
    title: last ? 'All levels passed!' : `Level ${levelNumber} passed!`,
    message: last ? PRAISE.at(-1) : PRAISE[(levelNumber - 1) % (PRAISE.length - 1)],
    perfect: errorCount === 0,
    // One light per level passed, so the wave grows as the player gets further.
    lights: levelNumber,
    confetti: last ? 48 : 20,
    // The last level gets a convoy, one car in each lamp colour.
    cars: last ? 3 : 1,
  };
}
