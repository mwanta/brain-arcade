import { CONCERN_LINE, NOTE, memoryAgeView } from './memoryAgeView.js';

const BANNED = /decline|impairment|dementia|risk/i;

const base = (over = {}) => ({
  status: 'ok',
  game_id: 50,
  real_age: 34,
  memory_age: {
    estimate: 34.4,
    low: 26.2,
    high: 44.8,
    at_peak: false,
    clamped: false,
    confidence: 80,
  },
  gap: 0.4,
  gap_band: 'typical',
  current: {
    plays_used: 3,
    ability: 0.4,
    detail_score: 0.7,
    se: 0.05,
    rec: 0.9,
    ldi: 0.6,
    peer_percentile: 0.5,
  },
  latest_play: { play_id: 1, valid: true, flags: [], context: [] },
  change: { available: false, meaningful: false, direction: null, delta: null, threshold: null },
  trend: { direction: null, slope_per_play: null, se: null },
  history: [],
  check_in_effects: [],
  norm: { version: 'la-norm-0.2', ready: true, players: 60, age_min: 18, age_max: 73 },
  note: 'x',
  ...over,
});
const withAge = (m) => base({ memory_age: { ...base().memory_age, ...m } });

const allText = (v) =>
  [
    v.headline,
    v.rangeText,
    v.gapText,
    v.changeText,
    v.trendText,
    v.note,
    ...v.contextChips,
    ...v.howItWorks,
  ]
    .filter(Boolean)
    .join(' ');

describe('memoryAgeView', () => {
  test('ok: typical headline with the range, gap wording, the note', () => {
    const v = memoryAgeView(base(), { realAge: 34 });
    expect(v.status).toBe('ok');
    expect(v.headline).toBe("Your detail memory read like a typical 34-year-old's (range 26-45).");
    expect(v.rangeText).toMatch(/26 to 45/);
    expect(v.gapText).toBe('Your range includes your age, which is typical.');
    expect(v.bandClass).toBe('typical');
    expect(v.note).toBe(NOTE);
    expect(v.note).toMatch(/research prototype/);
    expect(v.howItWorks.join(' ')).toMatch(/REC/);
    expect(v.howItWorks.join(' ')).toMatch(/LDI/);
  });

  test('gap bands: younger and older', () => {
    const younger = memoryAgeView(base({ gap_band: 'younger', real_age: 60 }), { realAge: 60 });
    expect(younger.gapText).toBe("That's on the younger side for your age.");
    expect(younger.bandClass).toBe('younger');
    const older = memoryAgeView(base({ gap_band: 'older', real_age: 20 }), { realAge: 20 });
    expect(older.bandClass).toBe('older');
    expect(older.gapText).toMatch(/older/);
  });

  test('gap band is derived from realAge when the response lacks it', () => {
    const r = base();
    delete r.gap_band;
    expect(memoryAgeView(r, { realAge: 60 }).bandClass).toBe('younger');
    expect(memoryAgeView(r, { realAge: 20 }).bandClass).toBe('older');
    expect(memoryAgeView(r, { realAge: 30 }).bandClass).toBe('typical');
  });

  test('at peak: peak wording', () => {
    const v = memoryAgeView(withAge({ at_peak: true, estimate: 22, low: 18, high: 27 }), {
      realAge: 24,
    });
    expect(v.headline).toBe('Your detail memory read in the peak range (22 or younger).');
    expect(v.rangeText).toMatch(/22 or younger/);
  });

  test('range reaching below the peak reads "22 or younger", not a number below 22', () => {
    const v = memoryAgeView(withAge({ estimate: 27, low: 18, high: 38.3 }), { realAge: 27 });
    expect(v.headline).toMatch(/up to 38/);
    expect(v.rangeText).toMatch(/22 or younger to 38/);
    expect(v.headline).not.toMatch(/\b18\b/);
  });

  test('clamped: the top of the norms is shown as an open end', () => {
    const v = memoryAgeView(withAge({ estimate: 73, low: 62.4, high: 73, clamped: true }), {
      realAge: 70,
    });
    expect(v.headline).toMatch(/older end of the norms \(73 or older\)/);
    expect(v.headline).toMatch(/62-73\+/);
    expect(v.rangeText).toMatch(/73\+/);
  });

  test('provisional: early reading line with the number of plays', () => {
    const one = memoryAgeView(base({ status: 'provisional', current: { plays_used: 1 } }), {
      realAge: 34,
    });
    expect(one.headline).toBe('Early reading from 1 play. It gets sharper with more plays.');
    expect(one.rangeText).toMatch(/typical 34-year-old/);
    const two = memoryAgeView(base({ status: 'provisional', current: { plays_used: 2 } }), {
      realAge: 34,
    });
    expect(two.headline).toMatch(/2 plays/);
  });

  test('norms_not_ready, insufficient_data, no_plays: no age claimed', () => {
    const nr = memoryAgeView(base({ status: 'norms_not_ready', memory_age: null }), {
      realAge: 34,
    });
    expect(nr.headline).toBe('Not enough players yet to estimate an age; here are your scores.');
    expect(nr.rangeText).toBeNull();
    expect(nr.gapText).toBeNull();
    expect(nr.bandClass).toBeNull();
    const ins = memoryAgeView(base({ status: 'insufficient_data', memory_age: null }), {});
    expect(ins.status).toBe('insufficient_data');
    expect(ins.headline).toBeTruthy();
    const none = memoryAgeView({ status: 'no_plays', real_age: 30 }, { realAge: 30 });
    expect(none.status).toBe('no_plays');
    expect(none.headline).toMatch(/Finish a play/);
    expect(none.note).toBe(NOTE);
  });

  test('missing or odd responses do not throw', () => {
    expect(memoryAgeView(null, {}).status).toBe('unknown');
    expect(memoryAgeView({}, {}).note).toBe(NOTE);
    expect(memoryAgeView({ status: 'ok' }, {}).headline).toBeTruthy();
  });

  test('context chips from the latest play (and why a play was not counted)', () => {
    const v = memoryAgeView(
      base({
        latest_play: {
          flags: ['timeouts'],
          context: ['short_sleep', 'high_stress', 'high_caffeine'],
        },
      }),
      { realAge: 34 }
    );
    expect(v.contextChips).toContain('Short sleep often lowers detail memory for a day.');
    expect(v.contextChips).toHaveLength(4);
    expect(memoryAgeView(base(), {}).contextChips).toEqual([]);
  });

  test('change: higher, lower (adds the doctor line), in line, unavailable', () => {
    const change = (c) => memoryAgeView(base({ change: c }), { realAge: 34 }).changeText;
    expect(change({ available: true, meaningful: true, direction: 'higher', delta: 0.1 })).toBe(
      'Your recent plays are meaningfully higher than your first ones.'
    );
    const lower = change({ available: true, meaningful: true, direction: 'lower', delta: -0.1 });
    expect(lower).toMatch(/meaningfully lower than your first ones/);
    expect(lower).toContain(CONCERN_LINE);
    const flat = change({ available: true, meaningful: false, direction: null });
    expect(flat).toMatch(/in line/);
    expect(flat).not.toContain(CONCERN_LINE);
    expect(change({ available: false })).toBeNull();
    const higher = change({ available: true, meaningful: true, direction: 'higher' });
    expect(higher).not.toContain(CONCERN_LINE);
  });

  test('trend wording, and the swing line when there is no trend', () => {
    const trend = (t) => memoryAgeView(base({ trend: t }), {}).trendText;
    expect(trend({ direction: 'rising' })).toMatch(/rising/);
    expect(trend({ direction: 'falling' })).toMatch(/easing/);
    expect(trend({ direction: 'steady' })).toMatch(/steady/);
    expect(trend({ direction: null })).toBe(
      'Single readings swing with sleep, stress and focus; the trend tells you more.'
    );
  });

  test('never alarming: no "decline", "impairment", "dementia" or "risk" in any output', () => {
    const variants = [];
    for (const status of [
      'ok',
      'provisional',
      'norms_not_ready',
      'insufficient_data',
      'no_plays',
    ]) {
      for (const gap_band of ['typical', 'younger', 'older']) {
        for (const direction of ['higher', 'lower']) {
          for (const trendDir of ['rising', 'falling', 'steady', null]) {
            variants.push(
              base({
                status,
                gap_band,
                change: { available: true, meaningful: true, direction },
                trend: { direction: trendDir },
                latest_play: {
                  flags: ['low_rec', 'bias', 'timeouts', 'few_lures'],
                  context: ['short_sleep', 'high_stress', 'high_caffeine'],
                },
              })
            );
          }
        }
      }
    }
    variants.push(withAge({ at_peak: true }), withAge({ clamped: true, low: 60, high: 73 }));
    for (const r of variants)
      expect(allText(memoryAgeView(r, { realAge: 40 }))).not.toMatch(BANNED);
  });
});
