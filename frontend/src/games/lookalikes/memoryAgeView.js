/**
 * Words for the memory-age reading (GET /players/:id/stats/memory-age, norm la-norm-0.2).
 * Pure: response -> strings. Never alarming: no medical claims, no scary vocabulary.
 *
 * memoryAgeView(response, { realAge }) ->
 *   { status, headline, rangeText, gapText, bandClass, contextChips, changeText, trendText,
 *     note, howItWorks }
 * Text fields are strings or null; contextChips and howItWorks are arrays of strings.
 * bandClass: 'typical' | 'younger' | 'older' | null.
 */

export const NOTE =
  'Lookalikes is a research prototype for tracking your own trends, not a medical or diagnostic test. Its age norms are provisional.';
export const CONCERN_LINE = "If you're ever concerned about your memory, talk to a doctor.";
export const SWING_LINE =
  'Single readings swing with sleep, stress and focus; the trend tells you more.';

const PEAK_AGE = 22;

export const CONTEXT_TEXT = {
  short_sleep: 'Short sleep often lowers detail memory for a day.',
  high_stress: 'A stressful day can make detail memory read lower.',
  high_caffeine: 'A lot of caffeine can make focus, and so scores, uneven.',
};

const FLAG_TEXT = {
  low_rec: "Your latest play wasn't counted: too many repeats were missed to read it fairly.",
  bias: "Your latest play wasn't counted: too many new creatures were called repeats or lookalikes.",
  timeouts: "Your latest play wasn't counted: too many creatures timed out.",
  few_lures: "Your latest play wasn't counted: it had too few lookalikes to read.",
};

export const HOW_IT_WORKS = [
  'Each level mixes new creatures, exact repeats and lookalikes (near-twins with a part changed).',
  'Spotting repeats (REC) is how often you said Seen to an exact repeat, minus how often you said Seen to a new creature. It is a plain recognition score and changes little with age.',
  'Telling twins apart (LDI) is how often you called a lookalike a Lookalike, minus how often you called a new creature a Lookalike. The closer the twin, the harder it is, and this detail memory is the part that tends to ease with age.',
  'From how you did on lookalikes of different closeness and gaps we estimate a detail score, then find the age at which players in our norm group typically score the same. That age, with its likely range, is your memory age.',
  'It is an estimate from a game. Sleep, stress and focus move a single reading, so watch the trend across plays rather than any one number.',
];

const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const whole = (x) => Math.round(x);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function rangeParts(m) {
  const lowText = m.low <= PEAK_AGE ? `${PEAK_AGE} or younger` : String(whole(m.low));
  const highText = m.clamped ? `${whole(m.high)}+` : String(whole(m.high));
  return { lowText, highText };
}

function ageHeadline(m) {
  if (m.at_peak) return `Your detail memory read in the peak range (${PEAK_AGE} or younger).`;
  const { lowText, highText } = rangeParts(m);
  const range = m.low <= PEAK_AGE ? `up to ${highText}` : `${lowText}-${highText}`;
  const who = m.clamped
    ? `at the older end of the norms (${whole(m.estimate)} or older)`
    : `like a typical ${whole(m.estimate)}-year-old's`;
  return `Your detail memory read ${who} (range ${range}).`;
}

function rangeText(m) {
  if (m.at_peak) return `Typical for ${PEAK_AGE} or younger (${m.confidence ?? 80}% range).`;
  const { lowText, highText } = rangeParts(m);
  return `Likely range: ${lowText} to ${highText} (${m.confidence ?? 80}% confidence).`;
}

function gapTextFor(band) {
  if (band === 'typical') return 'Your range includes your age, which is typical.';
  if (band === 'younger') {
    return "That's on the younger side for your age.";
  }
  if (band === 'older') return 'That read a little older than your age this time.';
  return null;
}

function changeTextFor(change) {
  if (!change || !change.available) return null;
  if (!change.meaningful) return 'Your recent plays are in line with your first ones.';
  if (change.direction === 'higher') {
    return 'Your recent plays are meaningfully higher than your first ones.';
  }
  if (change.direction === 'lower') {
    return `Your recent plays are meaningfully lower than your first ones. ${SWING_LINE} ${CONCERN_LINE}`;
  }
  return 'Your recent plays differ from your first ones.';
}

function trendTextFor(trend) {
  const dir = trend?.direction ?? null;
  if (dir === 'rising') return 'Across your plays the trend is rising.';
  if (dir === 'falling') return 'Across your plays the trend is easing a little.';
  if (dir === 'steady') return 'Across your plays the trend is steady.';
  return SWING_LINE;
}

function chipsFor(response) {
  const latest = response.latest_play ?? {};
  const chips = [];
  for (const key of latest.context ?? []) if (CONTEXT_TEXT[key]) chips.push(CONTEXT_TEXT[key]);
  for (const key of latest.flags ?? []) if (FLAG_TEXT[key]) chips.push(FLAG_TEXT[key]);
  return chips;
}

const empty = (status, headline, response) => ({
  status,
  headline,
  rangeText: null,
  gapText: null,
  bandClass: null,
  contextChips: response ? chipsFor(response) : [],
  changeText: null,
  trendText: null,
  note: NOTE,
  howItWorks: HOW_IT_WORKS,
});

export function memoryAgeView(response, { realAge } = {}) {
  if (!response || typeof response !== 'object') {
    return empty('unknown', 'Your memory age is not available just now.', null);
  }
  const status = response.status ?? 'unknown';
  const usedPlays = response.current?.plays_used ?? 0;

  if (status === 'no_plays') {
    return empty('no_plays', 'Finish a play to see your first memory-age reading.', response);
  }
  if (status === 'insufficient_data') {
    return empty(
      status,
      'None of your plays could be read yet. Try again with a little more focus; a full level helps.',
      response
    );
  }
  if (status === 'norms_not_ready') {
    return empty(
      status,
      'Not enough players yet to estimate an age; here are your scores.',
      response
    );
  }

  const m = response.memory_age;
  if (!m || !isNum(m.estimate)) {
    return empty(
      status,
      'Not enough players yet to estimate an age; here are your scores.',
      response
    );
  }

  const age = isNum(realAge) ? realAge : response.real_age;
  let gapBand = response.gap_band ?? null;
  if (!gapBand && isNum(age) && isNum(m.low) && isNum(m.high)) {
    gapBand = age < m.low ? 'older' : age > m.high ? 'younger' : 'typical';
  }
  const bandClass = ['typical', 'younger', 'older'].includes(gapBand) ? gapBand : null;
  const provisional = status === 'provisional';
  const headline = provisional
    ? `Early reading from ${plural(usedPlays || 1, 'play')}. It gets sharper with more plays.`
    : ageHeadline(m);
  const rangeLine = provisional ? ageHeadline(m) : rangeText(m);
  return {
    status,
    headline,
    rangeText: rangeLine,
    gapText: gapTextFor(gapBand),
    bandClass,
    contextChips: chipsFor(response),
    changeText: changeTextFor(response.change),
    trendText: trendTextFor(response.trend),
    note: NOTE,
    howItWorks: HOW_IT_WORKS,
  };
}
