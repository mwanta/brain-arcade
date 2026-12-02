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

// Section 5 of the spec: exact Poisson-binomial pass rates (percent) for the shipped streams and
// level table (max_errors 3, 3, 4, 3, 3, ... after the round-1 retune; the original 2-slips-everywhere
// table gave 97.7, 96.9, 94.1, 91.3, 87.3, 80.7, 66.8, 52.3, 44.6, 35.6, a 3.6% chance of a clear run).
const SPEC_AGE25 = [99.7, 99.6, 98.9, 98.4, 96.7, 94.2, 86.8, 77.4, 70.9, 62.3];
const SPEC_AGE70_L1 = 98.5;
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
const STRONG25 = { ...AGE25, skill: 0.8 };

// A run only reaches a level by clearing the ones before it, so the chance of clearing level k in
// one run is the product of the per-level pass rates up to k.
const sequential = (rates) => {
  let p = 1;
  return rates.map((r) => (p *= r / 100) * 100);
};

// P(Binomial(repeats, q) + Binomial(lures, 1 - q) <= maxErrors): a player with perfect old/new
// memory but no detail, who answers Lookalike for an old item with probability q.
function familiarityPass(level, q) {
  const binom = (n, p) => {
    const out = new Array(n + 1).fill(0);
    let c = 1;
    for (let k = 0; k <= n; k++) {
      out[k] = c * p ** k * (1 - p) ** (n - k);
      c = (c * (n - k)) / (k + 1);
    }
    return out;
  };
  const a = binom(level.repeatCount, q);
  const b = binom(level.lureCount, 1 - q);
  let p = 0;
  a.forEach((x, i) =>
    b.forEach((y, j) => {
      if (i + j <= level.maxErrors) p += x * y;
    })
  );
  return p;
}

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
    // lag 15, short sleep, stress 5, exercised, skill 0.8, play 3, bin 5, age 22
    const p = lureProbability(
      { bin: 5, lag: 15 },
      { ...base, skill: 0.8, playNumber: 3, sleptUnder6h: true, stress: 5, exercised: true }
    );
    expect(p).toBeCloseTo(
      0.9 + 0.08 + 0.15 * 0.3 - 0.006 * 10 + 0.05 * Math.log(3) - 0.05 - 0.02 + 0.02,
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
  let strong;
  beforeAll(() => {
    age25 = calibrate(AGE25, 1);
    age70 = calibrate(AGE70, 2);
    strong = calibrate(STRONG25, 3);
    // Reported by the engine lane: simulated pass rates beside the spec's exact ones.
    console.info(
      `age 25 simulated: ${age25.sim.join(', ')}\nage 25 exact (this build): ${age25.exact.join(', ')}\n` +
        `age 25 spec exact: ${SPEC_AGE25.join(', ')}\n` +
        `age 70 L1 simulated ${age70.sim[0]} (exact ${age70.exact[0]}, spec ${SPEC_AGE70_L1})
` +
        `sequential clear, age 25: ${sequential(age25.exact)
          .map((x) => x.toFixed(1))
          .join(', ')}
` +
        `sequential clear, skill 0.8: ${sequential(strong.exact)
          .map((x) => x.toFixed(1))
          .join(', ')}`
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

  test('the pass rate falls at every level, by 2 points or more from L5 on', () => {
    // L1-L4 are a warm-up plateau (L3 and L5 have a single lure bin, so max_errors alone cannot
    // space them further); the rate still falls at every level.
    for (let k = 1; k < 10; k++) expect(age25.exact[k]).toBeLessThan(age25.exact[k - 1]);
    for (let k = 5; k < 10; k++) {
      expect(age25.exact[k - 1] - age25.exact[k]).toBeGreaterThanOrEqual(2);
    }
  });

  test('sequential: a typical 25-year-old clears L10 in 15-30% of runs, a strong one in 30-50%', () => {
    const typical = sequential(age25.exact);
    const strongSeq = sequential(strong.exact);
    expect(typical[9]).toBeGreaterThanOrEqual(15);
    expect(typical[9]).toBeLessThanOrEqual(30);
    expect(strongSeq[9]).toBeGreaterThanOrEqual(30);
    expect(strongSeq[9]).toBeLessThanOrEqual(50);
  });

  test('sequential: a coin-flip familiarity-only player clears L5 in under 1% of runs', () => {
    const p = LEVELS.slice(0, 5).reduce((acc, level) => acc * familiarityPass(level, 0.5), 1);
    expect(p).toBeLessThan(0.01);
  });

  test('L10 on its own sits between 55% and 70% for age 25 (tolerance on the simulated rate)', () => {
    expect(age25.exact[9]).toBeGreaterThanOrEqual(55);
    expect(age25.exact[9]).toBeLessThanOrEqual(70);
    expect(age25.sim[9]).toBeGreaterThanOrEqual(55 - TOLERANCE);
    expect(age25.sim[9]).toBeLessThanOrEqual(70 + TOLERANCE);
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
