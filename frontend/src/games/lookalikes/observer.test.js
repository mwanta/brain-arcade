import { createRng } from '../drift/random.js';
import {
  MODEL,
  answerDistribution,
  lureProbability,
  passProbability,
  repeatProbability,
  simulateAnswer,
  simulateLevel,
  simulateRun,
  timeoutProbability,
} from './observer.js';
import { LEVELS } from './settings.js';
import { buildLevel } from './stream.js';

// Section 5 of the spec: exact Poisson-binomial pass rates (percent) with the level table.
// Exact Poisson-binomial rates for the shipped streams (after the 2026-12-01 leak fix shortened lags;
// the original uniform-lag spec values were 97.8, 97.0, 94.1, 91.0, 86.6, 78.7, 64.2, 48.1, 40.9, 30.8).
const SPEC_AGE25 = [97.7, 96.9, 94.1, 91.3, 87.3, 80.7, 66.8, 52.3, 44.6, 35.6];
const SPEC_AGE70_L1 = 92.6;
const TOLERANCE = 3; // points of sampling error

const STREAMS = 300; // built runs, each simulated three times = 1,000 simulated runs per profile
const SIMS_PER_STREAM = 3;
const AGE25 = {
  age: 25,
  skill: 0.5,
  playNumber: 1,
  sleptUnder6h: false,
  stress: 3,
  exercised: false,
};
const AGE70 = { ...AGE25, age: 70 };

const streams = [];
beforeAll(() => {
  for (let s = 0; s < STREAMS; s++) {
    const history = [];
    streams.push(
      LEVELS.map((level) => {
        const { items } = buildLevel({ runSeed: 900000 + s, level, history });
        for (const it of items) history.push(it.code);
        return items;
      })
    );
  }
});

function calibrate(player, seed) {
  const rng = createRng(seed);
  const exact = new Array(10).fill(0);
  const sim = new Array(10).fill(0);
  for (const run of streams) {
    LEVELS.forEach((level, k) => {
      exact[k] += passProbability(run[k], level, player);
      for (let r = 0; r < SIMS_PER_STREAM; r++) {
        if (simulateLevel(rng, run[k], level, player).result.passed) sim[k] += 1;
      }
    });
  }
  const pct = (x, n) => Math.round((1000 * x) / n) / 10;
  return {
    exact: exact.map((x) => pct(x, STREAMS)),
    sim: sim.map((x) => pct(x, STREAMS * SIMS_PER_STREAM)),
  };
}

describe('model', () => {
  test('is the v0.2 response model with the spec formula', () => {
    expect(MODEL.version).toBe('la-response-0.2');
    expect(MODEL.formula).toMatch(/binOffset\[bin\]/);
  });

  test('lure probability follows the spec formula for hand-picked cases', () => {
    const base = { age: 22, skill: 0.5, playNumber: 1, stress: 3 };
    // 0.90 + binOffset[3] (0) at the peak, mean skill, lag 5, first play.
    expect(lureProbability({ bin: 3, lag: 5 }, base)).toBeCloseTo(0.9, 10);
    // age 42, bin 1: 0.90 - 0.24 + 1.0 * (-0.008 * 20) = 0.5
    expect(lureProbability({ bin: 1, lag: 5 }, { ...base, age: 42 })).toBeCloseTo(0.5, 10);
    // age 70, bin 3: 0.90 + 0.6 * (-0.008 * 48 - 0.002 * 10) = 0.9 - 0.6 * 0.404
    expect(lureProbability({ bin: 3, lag: 5 }, { ...base, age: 70 })).toBeCloseTo(0.6576, 10);
    // lag 15, short sleep, stress 5, exercised, skill 1, play 3, bin 5, age 22
    const p = lureProbability(
      { bin: 5, lag: 15 },
      { ...base, skill: 1, playNumber: 3, sleptUnder6h: true, stress: 5, exercised: true }
    );
    expect(p).toBeCloseTo(
      0.9 + 0.08 + 0.15 * 0.5 - 0.006 * 10 + 0.02 * Math.log(3) - 0.05 - 0.02 + 0.02,
      10
    );
    // clamps
    expect(lureProbability({ bin: 1, lag: 40 }, { ...base, age: 99, skill: 0 })).toBe(0.02);
    expect(
      lureProbability({ bin: 5, lag: 2 }, { ...base, skill: 1, playNumber: 50 })
    ).toBeLessThanOrEqual(0.98);
  });

  test('repeat and timeout probabilities', () => {
    expect(repeatProbability({ lag: 3 }, { skill: 0.5 })).toBeCloseTo(0.985, 10);
    expect(repeatProbability({ lag: 13 }, { skill: 0.5 })).toBeCloseTo(0.955, 10);
    expect(repeatProbability({ lag: 0 }, { skill: 1 })).toBeCloseTo(0.995, 10);
    expect(timeoutProbability({ age: 20 })).toBeCloseTo(0.004, 10);
    expect(timeoutProbability({ age: 70 })).toBeCloseTo(0.009, 10);
  });

  test('answer distributions sum to 1', () => {
    for (const item of [
      { type: 'new' },
      { type: 'repeat', lag: 6 },
      { type: 'lure', bin: 2, lag: 9 },
    ]) {
      const d = answerDistribution(item, AGE70);
      expect(d.new + d.seen + d.lookalike + d.timeout).toBeCloseTo(1, 10);
    }
  });

  test('simulateAnswer is deterministic per rng and gives plausible response times', () => {
    const item = { type: 'lure', bin: 3, lag: 6 };
    const a = simulateAnswer(createRng(4), item, AGE25);
    expect(simulateAnswer(createRng(4), item, AGE25)).toEqual(a);
    const rng = createRng(5);
    let timeouts = 0;
    for (let i = 0; i < 2000; i++) {
      const r = simulateAnswer(rng, item, AGE70);
      if (r.response === null) {
        timeouts += 1;
        expect(r.rtMs).toBeNull();
      } else {
        expect(r.rtMs).toBeGreaterThanOrEqual(650 + 6 * 50);
        expect(r.rtMs).toBeLessThanOrEqual(650 + 6 * 50 + 300);
      }
    }
    expect(timeouts).toBeLessThan(60);
  });

  test('simulateRun plays whole levels with buildLevel and stops after a failed one', () => {
    const run = simulateRun(12345, AGE25, LEVELS);
    expect(run.levels.length).toBeGreaterThan(0);
    const last = run.levels[run.levels.length - 1];
    expect(run.levels.slice(0, -1).every((l) => l.passed)).toBe(true);
    if (run.levels.length < LEVELS.length) expect(last.passed).toBe(false);
    expect(run.score).toBe(run.levels.filter((l) => l.passed).length);
    expect(simulateRun(12345, AGE25, LEVELS).score).toBe(run.score);
    const all = simulateRun(12345, { ...AGE25, skill: 0 }, LEVELS, { stopOnFail: false });
    expect(all.levels).toHaveLength(10);
  });
});

describe('calibration against section 5 of the spec', () => {
  let age25;
  let age70;
  beforeAll(() => {
    age25 = calibrate(AGE25, 1);
    age70 = calibrate(AGE70, 2);
    // Reported by the engine lane: simulated pass rates beside the spec's exact ones.
    console.info(
      `age 25 simulated: ${age25.sim.join(', ')}\nage 25 exact (this build): ${age25.exact.join(', ')}\n` +
        `age 25 spec exact: ${SPEC_AGE25.join(', ')}\n` +
        `age 70 L1 simulated ${age70.sim[0]} (exact ${age70.exact[0]}, spec ${SPEC_AGE70_L1})`
    );
  });

  test('age 25 simulation matches the exact rates, which match the spec within tolerance', () => {
    age25.sim.forEach((p, k) => {
      expect(Math.abs(age25.exact[k] - SPEC_AGE25[k])).toBeLessThanOrEqual(TOLERANCE);
      expect(Math.abs(p - age25.exact[k])).toBeLessThanOrEqual(TOLERANCE + 1.5);
    });
  });

  test('age 25 passes L1 at 97% or better (minus tolerance)', () => {
    expect(age25.sim[0]).toBeGreaterThanOrEqual(97 - TOLERANCE);
    expect(age25.exact[0]).toBeGreaterThanOrEqual(97 - 0.5);
  });

  test('the pass rate falls at every level, by at least 3 points from L3 on', () => {
    for (let k = 1; k < 10; k++) expect(age25.exact[k]).toBeLessThanOrEqual(age25.exact[k - 1]);
    for (let k = 3; k < 10; k++) {
      expect(age25.exact[k - 1] - age25.exact[k]).toBeGreaterThanOrEqual(3 - 0.5);
    }
  });

  test('L10 sits between 20% and 38% (tolerance on the simulated rate)', () => {
    expect(age25.exact[9]).toBeGreaterThanOrEqual(20);
    expect(age25.exact[9]).toBeLessThanOrEqual(38);
    expect(age25.sim[9]).toBeGreaterThanOrEqual(20 - TOLERANCE);
    expect(age25.sim[9]).toBeLessThanOrEqual(38 + TOLERANCE);
  });

  test('age 70 / skill 0.5 passes L1 at 85% or better (minus tolerance)', () => {
    expect(age70.sim[0]).toBeGreaterThanOrEqual(85 - TOLERANCE);
    expect(age70.exact[0]).toBeGreaterThanOrEqual(85);
    expect(Math.abs(age70.exact[0] - SPEC_AGE70_L1)).toBeLessThanOrEqual(TOLERANCE);
  });

  test('older players do worse on every level', () => {
    for (let k = 0; k < 10; k++) expect(age70.exact[k]).toBeLessThanOrEqual(age25.exact[k]);
  });
});
