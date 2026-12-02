import { distance } from './creatures.js';
import { LURE_MAX, NEW_MIN, inBin } from './lures.js';
import { label } from './stream.js';
import { buildRetry, buildTutorial, listParts } from './tutorial.js';

describe('tutorial script', () => {
  const t = buildTutorial();

  test('eight steps in the specified order', () => {
    expect(t.steps).toHaveLength(8);
    expect(t.items.map((i) => i.type)).toEqual([
      'new',
      'new',
      'repeat',
      'new',
      'repeat',
      'new',
      'lure',
      'lure',
    ]);
    expect(t.items.map((i) => i.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  test('New, then Seen, then Lookalike: each taught, then tried', () => {
    expect(t.steps.map((s) => s.concept)).toEqual([
      'new',
      'new',
      'seen',
      'seen',
      'seen',
      'lookalike',
      'lookalike',
      'lookalike',
    ]);
    expect(t.steps.map((s) => s.kind)).toEqual([
      'teach',
      'try',
      'teach',
      'mix',
      'try',
      'mix',
      'teach',
      'try',
    ]);
    // The taught steps spotlight their button; the others do not.
    expect(t.steps.map((s) => s.spotlight)).toEqual([
      'new',
      null,
      'seen',
      null,
      null,
      null,
      'lookalike',
      null,
    ]);
    // Each spotlight is the right answer.
    for (const s of t.steps) if (s.spotlight) expect(s.item.expected).toBe(s.spotlight);
    // Original beside it: the exact repeat, then the lure with its changed parts.
    expect(t.steps[2].reference).toBe(1);
    expect(t.steps[2].compare).toBe('same');
    expect(t.steps[6].reference).toBe(t.items[6].ref);
    expect(t.steps[6].compare).toBe('changed');
    expect(t.steps[6].changed.length).toBeGreaterThanOrEqual(1);
    expect(t.steps[6].coach).toContain(listParts(t.steps[6].changed));
    // The taught lookalike changes one part; the try-it lookalike is a harder, two-part one.
    expect(t.items[6].bin).toBe(3);
    expect(t.items[7].bin).toBe(4);
  });

  test('the lessons are short', () => {
    for (const s of t.steps) {
      expect(s.coach.length).toBeGreaterThan(10);
      expect(s.coach.split(/\s+/).length).toBeLessThanOrEqual(16);
      expect(s.right.split(/\s+/).length).toBeLessThanOrEqual(12);
      expect(s.wrong.split(/\s+/).length).toBeLessThanOrEqual(14);
      expect(s.hint).toBeNull();
    }
  });

  test('creatures obey the distance rules and the labels agree with the script', () => {
    expect(label(t.items, [])).toEqual(t.items.map((i) => i.expected));
    for (const it of t.items) {
      if (it.type === 'lure') {
        const src = t.items[it.ref - 1];
        expect(inBin(distance(src.creature, it.creature), it.bin)).toBe(true);
        expect(distance(src.creature, it.creature)).toBeLessThanOrEqual(LURE_MAX);
      }
      if (it.type === 'repeat') expect(it.code).toBe(t.items[it.ref - 1].code);
      if (it.type === 'new') {
        for (const prev of t.items.slice(0, it.index - 1)) {
          expect(distance(prev.creature, it.creature)).toBeGreaterThanOrEqual(NEW_MIN);
        }
      }
    }
  });

  test('step 6 is a New creature of the same family as an earlier one', () => {
    const fam = t.items[5].creature.family;
    expect(t.items.slice(0, 5).some((i) => i.creature.family === fam)).toBe(true);
  });

  test('deterministic; steps carry what the tutorial screen reads', () => {
    expect(buildTutorial()).toEqual(t);
    expect(t.items).toEqual(t.steps.map((s) => s.item));
    expect(Object.keys(t.steps[0]).sort()).toEqual([
      'changed',
      'coach',
      'compare',
      'concept',
      'hint',
      'item',
      'kind',
      'reference',
      'right',
      'spotlight',
      'wrong',
    ]);
  });

  test('the closing recap shows the three buttons with their keys', () => {
    expect(t.outro.title).toBeTruthy();
    expect(t.outro.recap.map((r) => r.response)).toEqual(['new', 'lookalike', 'seen']);
    expect(t.outro.recap.map((r) => r.keys[0])).toEqual(['1', '2', '3']);
    expect(t.outro.points.length).toBeGreaterThan(1);
  });

  test('listParts reads naturally', () => {
    expect(listParts(['tail'])).toBe('tail');
    expect(listParts(['tail', 'limbs'])).toBe('tail and legs');
    expect(listParts(['body', 'tail', 'eyes'])).toBe('body, tail and eyes');
  });
});

describe('tutorial retry', () => {
  const r = buildRetry();

  test('a source creature, then a near-twin of it with a hint and the changed part named', () => {
    expect(r.items.map((i) => i.type)).toEqual(['new', 'lure']);
    expect(r.items.map((i) => i.index)).toEqual([1, 2]);
    expect(r.items[1].ref).toBe(1);
    expect(inBin(distance(r.items[0].creature, r.items[1].creature), 3)).toBe(true);
    expect(r.steps[0].hint).toBeNull();
    expect(r.steps[1].hint).toContain('Hint');
    expect(r.steps[1].changed.length).toBeGreaterThanOrEqual(1);
    expect(r.steps[1].spotlight).toBe('lookalike');
    expect(r.steps[1].reference).toBe(1);
    expect(r.items).toEqual(r.steps.map((s) => s.item));
  });

  test('deterministic, and not the same twin as the first lesson', () => {
    expect(buildRetry()).toEqual(r);
    expect(r.items[1].code).not.toBe(buildTutorial().items[6].code);
  });
});
