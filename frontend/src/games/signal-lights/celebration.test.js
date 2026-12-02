import { describe, expect, it } from '@jest/globals';
import { celebrationFor } from './celebration.js';

describe('Signal Lights celebration', () => {
  it('grows by a light per level, with a different message each time', () => {
    const all = Array.from({ length: 10 }, (_, i) => celebrationFor(i + 1, 10, 1));
    expect(all.map((item) => item.lights)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(new Set(all.map((item) => item.message)).size).toBe(10);
    expect(all[0].title).toBe('Level 1 passed!');
  });

  it('saves the biggest celebration for the last level', () => {
    const ninth = celebrationFor(9, 10, 0);
    const last = celebrationFor(10, 10, 0);
    expect(last.title).toBe('All levels passed!');
    expect(last.cars).toBeGreaterThan(ninth.cars);
    expect(last.confetti).toBeGreaterThan(ninth.confetti);
  });

  it('marks a level with no errors', () => {
    expect(celebrationFor(1, 10, 0).perfect).toBe(true);
    expect(celebrationFor(1, 10, 1).perfect).toBe(false);
  });

  it('still has a message if the catalog gains levels', () => {
    expect(celebrationFor(14, 15, 0).message).toBeTruthy();
  });
});
