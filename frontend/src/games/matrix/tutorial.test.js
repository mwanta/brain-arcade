import { describe, expect, it } from '@jest/globals';
import { TUTORIAL_STEPS, demoFrames } from './tutorial.js';

describe('tutorial', () => {
  it('teaches a pattern that grows by one tile and repeats the earlier tiles', () => {
    const patterns = TUTORIAL_STEPS.map((step) => step.show);
    patterns.slice(1).forEach((pattern, i) => {
      expect(pattern.slice(0, patterns[i].length)).toEqual(patterns[i]);
    });
  });

  it('taps back exactly the pattern it shows', () => {
    TUTORIAL_STEPS.filter((step) => step.tap.length).forEach((step) =>
      expect(step.tap).toEqual(step.show)
    );
  });

  it('lights each shown and tapped tile once in the demo', () => {
    const step = TUTORIAL_STEPS[2];
    const lit = demoFrames(step)
      .map((frame) => frame.lit)
      .filter((cell) => cell !== null);
    expect(lit).toEqual([...step.show, ...step.tap]);
  });
});
