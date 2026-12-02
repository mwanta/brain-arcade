import { describe, expect, it } from '@jest/globals';
import { TUTORIAL_STEPS, demoFrames } from './tutorial.js';

describe('tutorial', () => {
  it('grows one pattern a tile at a time, up to six', () => {
    const growing = TUTORIAL_STEPS.slice(0, 4).map((step) => step.show);
    growing.slice(1).forEach((pattern, i) => {
      expect(pattern.slice(0, growing[i].length)).toEqual(growing[i]);
    });
    expect(growing.at(-1)).toHaveLength(6);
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
