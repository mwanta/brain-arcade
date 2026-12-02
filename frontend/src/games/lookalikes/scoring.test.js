import { EXPECTED, attemptPayload, judge, levelResult } from './scoring.js';
import { LEVELS } from './settings.js';
import { buildLevel } from './stream.js';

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
});
