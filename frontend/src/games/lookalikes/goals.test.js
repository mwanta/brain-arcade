import { bestDetailScore, closestCaught, closestFromServer, nextGoal } from './goals.js';

describe('secondary goals', () => {
  test('best detail score is the highest valid reading, as a percent', () => {
    expect(bestDetailScore(null)).toBeNull();
    expect(
      bestDetailScore({
        history: [
          { valid: true, detail_score: 0.41 },
          { valid: false, detail_score: 0.9 },
          { valid: true, detail_score: 0.57 },
        ],
        current: { detail_score: 0.52 },
      })
    ).toBe(57);
  });

  test('closest caught is the lowest bin with a catch', () => {
    expect(closestCaught([])).toBeNull();
    expect(
      closestCaught([
        { bin: 5, caught: 3, total: 3 },
        { bin: 3, caught: 1, total: 2 },
        { bin: 1, caught: 0, total: 2 },
      ])
    ).toBe(3);
    expect(closestFromServer({ latest_play: { per_bin: [{ bin: 2, lookalike: 1 }] } })).toBe(2);
  });

  test('next goal beats the level with the most slips, without alarm', () => {
    const log = [
      { levelNumber: 5, slips: 1 },
      { levelNumber: 6, slips: 2 },
    ];
    const goal = nextGoal(log, 3);
    expect(goal.level).toBe(6);
    expect(goal.text).toMatch(/Beat your Level 6 slips/);
    expect(nextGoal([{ levelNumber: 1, slips: 0 }], 4).text).toMatch(/closer than/);
    expect(nextGoal([], null).text).toMatch(/first run/);
  });
});
