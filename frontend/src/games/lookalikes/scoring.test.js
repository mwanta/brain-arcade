import { readFileSync } from 'node:fs';
import { EXPECTED, attemptPayload, judge, levelResult, rates, trialRows } from './scoring.js';
import { LEVELS } from './settings.js';
import { buildLevel } from './stream.js';

const vectors = JSON.parse(readFileSync(new URL('./scoringVectors.json', import.meta.url), 'utf8'));

describe('scoringVectors.json', () => {
  test('has at least 8 cases, with the kinds the spec lists', () => {
    expect(vectors.length).toBeGreaterThanOrEqual(8);
    const names = vectors.map((v) => v.name).join('|');
    expect(names).toMatch(/timeout/);
    expect(names).toMatch(/all wrong/);
    expect(names).toMatch(/no lures/);
    expect(names).toMatch(/opening-only/);
  });

  test.each(vectors.map((v) => [v.name, v]))(
    'rates() matches the hand-computed case: %s',
    (_n, v) => {
      const r = rates(v.trials, v.lagMin);
      for (const key of ['rec', 'ldi', 'recAll', 'ldiAll', 'bias']) {
        if (v.expected[key] === null) expect(r[key]).toBeNull();
        else expect(r[key]).toBeCloseTo(v.expected[key], 9);
      }
    }
  );

  test('vector rows are valid backend rows (refs point at earlier new rows, used once)', () => {
    for (const v of vectors) {
      const used = new Set();
      v.trials.forEach((t, i) => {
        expect(t.trial_number).toBe(i + 1);
        expect(t.correct).toBe(t.response === EXPECTED[t.trial_type]);
        expect((t.response === null) === (t.rt_ms === null)).toBe(true);
        if (t.trial_type === 'new') {
          expect(t.ref_trial).toBeNull();
        } else {
          expect(t.ref_trial).toBeLessThan(t.trial_number);
          expect(v.trials[t.ref_trial - 1].trial_type).toBe('new');
          expect(used.has(t.ref_trial)).toBe(false);
          used.add(t.ref_trial);
        }
        expect((t.similarity !== null) === (t.trial_type === 'lure')).toBe(true);
        if (i > 0) expect(t.onset_ms).toBeGreaterThan(v.trials[i - 1].onset_ms);
      });
    }
  });
});

describe('rates counts and per-bin', () => {
  test('counts use the backend view column names; timeouts are tallied apart', () => {
    const v = vectors.find((x) => /timeout/.test(x.name));
    const r = rates(v.trials, v.lagMin);
    expect(r.counts).toEqual({
      n_new: 3,
      n_new_eligible: 1,
      new_seen: 0,
      new_lookalike: 0,
      new_eligible_seen: 0,
      new_eligible_lookalike: 0,
      n_repeat: 1,
      repeat_seen: 1,
      repeat_lookalike: 0,
      n_lure: 2,
      lure_lookalike: 1,
      timeouts: 2,
    });
    expect(r.perBin).toEqual([
      { bin: 3, answered: 1, lookalike: 1, rate: 1 },
      { bin: 5, answered: 1, lookalike: 0, rate: 0 },
    ]);
  });
});

describe('judge, levelResult, payloads', () => {
  const lure = { index: 5, type: 'lure', bin: 3, code: '1-00000000000000000', ref: 2 };
  const level = { ...LEVELS[0], timeLimit: 4000, maxErrors: 2 };

  test('judge: right answer, wrong answer, timeout', () => {
    expect(judge(lure, 'lookalike')).toEqual({ correct: true, slip: false });
    expect(judge(lure, 'seen')).toEqual({ correct: false, slip: true });
    expect(judge(lure, null)).toEqual({ correct: false, slip: true });
    expect(judge({ type: 'repeat' }, 'seen').correct).toBe(true);
    expect(judge({ type: 'new' }, 'new').correct).toBe(true);
  });

  const { items } = buildLevel({ runSeed: 3, level: LEVELS[0], history: [] });
  const perfect = () =>
    items.map((it, i) => ({
      response: EXPECTED[it.type],
      rtMs: 900,
      onsetMs: i * 1500,
      input: 'key',
    }));

  test('a perfect level: zero slips, duration is the sum of answer times', () => {
    const r = levelResult(items, perfect(), LEVELS[0]);
    expect(r.slips).toBe(0);
    expect(r.passed).toBe(true);
    expect(r.failedAt).toBeNull();
    expect(r.durationMs).toBe(900 * items.length);
    const total = Object.values(r.caughtByBin).reduce((n, b) => n + b.total, 0);
    expect(total).toBe(LEVELS[0].lureCount);
  });

  test('max_errors slips pass, the next one fails (failedAt = that item); a timeout costs the full window', () => {
    const answers = perfect();
    const wrongAt = (k) => {
      answers[k] = { ...answers[k], response: 'new' === answers[k].response ? 'seen' : 'new' };
    };
    wrongAt(4);
    answers[8] = { response: null, rtMs: null, onsetMs: 8000, input: null };
    const level = { ...LEVELS[0], maxErrors: 2 };
    let r = levelResult(items, answers, level);
    expect(r.slips).toBe(2);
    expect(r.passed).toBe(true);
    expect(r.durationMs).toBe(900 * (items.length - 1) + LEVELS[0].timeLimit);
    wrongAt(12);
    r = levelResult(items, answers, level);
    expect(r.slips).toBe(3);
    expect(r.passed).toBe(false);
    expect(r.failedAt).toBe(items[12].index);
    // And with the shipped level 1 (3 slips), the third still passes.
    expect(levelResult(items, answers, LEVELS[0]).passed).toBe(LEVELS[0].maxErrors >= 3);
  });

  test('levelResult needs one answer per item', () => {
    expect(() => levelResult(items, [], level)).toThrow();
  });

  test('attemptPayload: ISO UTC with milliseconds, slips as error_count', () => {
    const result = { passed: false, durationMs: 31234, slips: 3 };
    const p = attemptPayload({
      levelId: 501,
      startedAt: Date.UTC(2026, 11, 1, 10, 0, 0, 7),
      result,
    });
    expect(p).toEqual({
      level_id: 501,
      passed: false,
      duration_ms: 31234,
      error_count: 3,
      started_at: '2026-12-01T10:00:00.007Z',
    });
  });

  test('trialRows: backend shape, timeouts have null response, rt and input', () => {
    const answers = perfect();
    answers[9] = { response: null, rtMs: null, onsetMs: 9000, input: null };
    const rows = trialRows(items, answers);
    expect(rows).toHaveLength(items.length);
    rows.forEach((row, i) => {
      expect(row.trial_number).toBe(items[i].index);
      expect(row.trial_type).toBe(items[i].type);
      expect(row.stimulus).toBe(items[i].code);
      expect(row.ref_trial).toBe(items[i].ref);
      expect(row.similarity).toBe(items[i].type === 'lure' ? items[i].bin : null);
    });
    expect(rows[9]).toMatchObject({ response: null, correct: false, rt_ms: null, input: null });
    expect(rows[0]).toMatchObject({ correct: true, rt_ms: 900, input: 'key', onset_ms: 0 });
    const slips = rows.filter((r) => !r.correct).length;
    expect(slips).toBe(levelResult(items, answers, LEVELS[0]).slips);
  });
});
