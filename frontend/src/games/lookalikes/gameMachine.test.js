import {
  ACK_MS,
  GAP_MS,
  MIN_VIEW_MS,
  PRACTICE_KEEP,
  REVIEW_ARM_MS,
  canBegin,
  createGame,
  currentItem,
  findItem,
  gameReducer,
  hookSnapshot,
  levelStats,
  nextDeadline,
  practiceStartBin,
  runEnded,
  runStats,
  upcomingItem,
} from './gameMachine.js';

// Hand-made items (no engine): what stream.js would produce, cut down to what the machine reads.
const EXPECTED = { new: 'new', repeat: 'seen', lure: 'lookalike' };
function item(index, type, extra = {}) {
  return {
    index,
    type,
    role: null,
    creature: null,
    code: `1-${String(index).padStart(17, '0')}`,
    ref: null,
    bin: null,
    lag: null,
    eligible: index > 2,
    expected: EXPECTED[type],
    key: `k${index}`,
    ...extra,
  };
}

// new, new, repeat of 1, new, lure of 2 (bin 4), new
const ITEMS = [
  item(1, 'new', { role: 'source' }),
  item(2, 'new', { role: 'source' }),
  item(3, 'repeat', { ref: 1, lag: 1 }),
  item(4, 'new', { role: 'foil' }),
  item(5, 'lure', { ref: 2, bin: 4, lag: 2 }),
  item(6, 'new', { role: 'foil' }),
];
const CORRECT = ['new', 'new', 'seen', 'new', 'lookalike', 'new'];

const level = (n, extra = {}) => ({
  levelId: 500 + n,
  levelNumber: n,
  trialCount: ITEMS.length,
  timeLimit: 4000,
  maxErrors: 2,
  lagMin: 2,
  lagMax: 5,
  lureBinMin: 4,
  lureBinMax: 5,
  ...extra,
});

const LEVELS = [level(1), level(2), level(3)];

const run = (state, ...actions) => actions.reduce(gameReducer, state);

function playReady(levels = LEVELS) {
  let s = createGame({ mode: 'play', levels });
  levels.forEach((_, i) => {
    s = gameReducer(s, { type: 'levelBuilt', levelIndex: i, items: ITEMS });
  });
  return s;
}

// Answers the item on screen at `at`, then ticks until the next item shows (or the level ends).
function answerAndAdvance(s, response, at) {
  s = gameReducer(s, { type: 'answer', response, now: at, input: 'key' });
  if (s.phase === 'review') {
    s = gameReducer(s, { type: 'tick', now: s.deadline });
    s = gameReducer(s, { type: 'continue', now: s.answeredAt + REVIEW_ARM_MS + 50 });
  } else {
    s = gameReducer(s, { type: 'tick', now: s.deadline });
  }
  if (s.phase === 'gap') s = gameReducer(s, { type: 'tick', now: s.deadline });
  return s;
}

function playLevel(s, responses, start = 1000) {
  s = gameReducer(s, { type: 'begin', now: start, wall: 1_700_000_000_000 });
  for (const response of responses) {
    s = answerAndAdvance(s, response, s.onsetAt + 500);
  }
  return s;
}

describe('createGame', () => {
  test('starts on the level intro', () => {
    const s = createGame({ mode: 'play', levels: LEVELS });
    expect(s.phase).toBe('levelIntro');
    expect(s.streams).toEqual([null, null, null]);
    expect(canBegin(s)).toBe(false);
  });

  test('rejects an unknown mode', () => {
    expect(() => createGame({ mode: 'arcade' })).toThrow(/mode/);
  });
});

describe('level generation ahead', () => {
  test('levelBuilt stores a stream once and enables Begin', () => {
    let s = createGame({ mode: 'play', levels: LEVELS });
    s = gameReducer(s, { type: 'levelBuilt', levelIndex: 0, items: ITEMS });
    expect(canBegin(s)).toBe(true);
    const again = gameReducer(s, { type: 'levelBuilt', levelIndex: 0, items: [item(1, 'new')] });
    expect(again).toBe(s);
    expect(upcomingItem(s)).toBe(ITEMS[0]);
  });

  test('begin is ignored until the stream exists', () => {
    const s = createGame({ mode: 'play', levels: LEVELS });
    expect(gameReducer(s, { type: 'begin', now: 0 })).toBe(s);
  });

  test('buildFailed records the error; a later build clears it', () => {
    let s = createGame({ mode: 'play', levels: LEVELS });
    s = gameReducer(s, { type: 'buildFailed', levelIndex: 0, message: 'boom' });
    expect(s.buildError).toEqual({ levelIndex: 0, message: 'boom' });
    s = gameReducer(s, { type: 'levelBuilt', levelIndex: 0, items: ITEMS });
    expect(s.buildError).toBeNull();
  });
});

describe('timing', () => {
  test('begin shows the first creature with a deadline at the time limit', () => {
    const s = gameReducer(playReady(), { type: 'begin', now: 1000, wall: 5 });
    expect(s.phase).toBe('showing');
    expect(currentItem(s)).toBe(ITEMS[0]);
    expect(s.onsetAt).toBe(1000);
    expect(s.levelStartedWall).toBe(5);
    expect(nextDeadline(s)).toBe(1000 + 4000);
  });

  test('a fast correct answer holds until onset + MIN_VIEW_MS, then a gap', () => {
    let s = gameReducer(playReady(), { type: 'begin', now: 1000 });
    s = gameReducer(s, { type: 'answer', response: 'new', now: 1300, input: 'click' });
    expect(s.phase).toBe('ack');
    expect(s.deadline).toBe(1000 + MIN_VIEW_MS);
    expect(s.answers[0]).toEqual({ response: 'new', rtMs: 300, onsetMs: 0, input: 'click' });
    expect(gameReducer(s, { type: 'tick', now: 1999 })).toBe(s);
    s = gameReducer(s, { type: 'tick', now: 2000 });
    expect(s.phase).toBe('gap');
    expect(s.deadline).toBe(2000 + GAP_MS);
    s = gameReducer(s, { type: 'tick', now: 2250 });
    expect(s.phase).toBe('showing');
    expect(currentItem(s)).toBe(ITEMS[1]);
    expect(s.onsetAt).toBe(2250);
  });

  test('a slow correct answer stamps for ACK_MS', () => {
    let s = gameReducer(playReady(), { type: 'begin', now: 0 });
    s = gameReducer(s, { type: 'answer', response: 'new', now: 2500 });
    expect(s.deadline).toBe(2500 + ACK_MS);
  });

  test('onset_ms is the offset from the level start', () => {
    let s = gameReducer(playReady(), { type: 'begin', now: 1000 });
    s = answerAndAdvance(s, 'new', 1500);
    s = gameReducer(s, { type: 'answer', response: 'new', now: s.onsetAt + 700 });
    expect(s.answers[1].onsetMs).toBe(1000 + GAP_MS);
    expect(s.answers[1].rtMs).toBe(700);
  });

  test('a press during the gap is not an answer to the next creature', () => {
    let s = gameReducer(playReady(), { type: 'begin', now: 0 });
    s = answerAndAdvance(s, 'new', 400);
    const onset = s.onsetAt;
    expect(gameReducer(s, { type: 'answer', response: 'new', now: onset - 5 })).toBe(s);
  });

  test('answers outside showing are ignored', () => {
    let s = gameReducer(playReady(), { type: 'begin', now: 0 });
    s = gameReducer(s, { type: 'answer', response: 'new', now: 100 });
    expect(gameReducer(s, { type: 'answer', response: 'seen', now: 150 })).toBe(s);
    expect(gameReducer(s, { type: 'answer', response: 'maybe', now: 150 })).toBe(s);
  });
});

describe('slips and review', () => {
  test('a wrong answer opens the review; Continue arms after REVIEW_ARM_MS', () => {
    let s = gameReducer(playReady(), { type: 'begin', now: 0 });
    s = gameReducer(s, { type: 'answer', response: 'seen', now: 800 });
    expect(s.phase).toBe('review');
    expect(s.slips).toBe(1);
    expect(s.feedback).toMatchObject({ response: 'seen', expected: 'new', correct: false });
    expect(gameReducer(s, { type: 'continue', now: 900 })).toBe(s);
    s = gameReducer(s, { type: 'tick', now: 800 + REVIEW_ARM_MS });
    expect(s.armed).toBe(true);
    expect(nextDeadline(s)).toBeNull();
    // No auto-advance: nothing is due until Continue.
    expect(gameReducer(s, { type: 'tick', now: 60_000 })).toBe(s);
    s = gameReducer(s, { type: 'continue', now: 5000 });
    expect(s.phase).toBe('gap');
  });

  test('a timeout is a slip with no response or rt', () => {
    let s = gameReducer(playReady(), { type: 'begin', now: 0 });
    s = gameReducer(s, { type: 'tick', now: 4010 });
    expect(s.phase).toBe('review');
    expect(s.answers[0]).toEqual({ response: null, rtMs: null, onsetMs: 0, input: null });
    expect(s.feedback.timedOut).toBe(true);
  });

  test('an answer that arrives after the window counts as a timeout', () => {
    let s = gameReducer(playReady(), { type: 'begin', now: 0 });
    s = gameReducer(s, { type: 'answer', response: 'new', now: 4200 });
    expect(s.phase).toBe('review');
    expect(s.answers[0].response).toBeNull();
  });

  test('more slips than max_errors sets failed, and the level is played to the end', () => {
    let s = gameReducer(playReady(), { type: 'begin', now: 0 });
    s = answerAndAdvance(s, 'seen', 500); // slip 1
    s = answerAndAdvance(s, 'seen', s.onsetAt + 500); // slip 2
    expect(s.failed).toBe(false);
    s = answerAndAdvance(s, 'new', s.onsetAt + 500); // slip 3
    expect(s.failed).toBe(true);
    expect(s.phase).toBe('showing');
    expect(currentItem(s)).toBe(ITEMS[3]);
    s = answerAndAdvance(s, 'new', s.onsetAt + 500);
    s = answerAndAdvance(s, 'lookalike', s.onsetAt + 500);
    s = answerAndAdvance(s, 'new', s.onsetAt + 500);
    expect(s.phase).toBe('levelDone');
    expect(s.answers).toHaveLength(ITEMS.length);
    expect(s.log[0]).toMatchObject({ levelNumber: 1, levelId: 501, slips: 3, passed: false });
    expect(runEnded(s)).toBe(true);
    expect(gameReducer(s, { type: 'nextLevel' })).toBe(s);
    s = gameReducer(s, { type: 'seeResults' });
    expect(s.phase).toBe('over');
  });
});

describe('levels', () => {
  test('a passed level leads to the next intro; the last one to the results', () => {
    let s = playLevel(playReady(), CORRECT);
    expect(s.phase).toBe('levelDone');
    expect(s.log[0].passed).toBe(true);
    expect(gameReducer(s, { type: 'seeResults' })).toBe(s);
    s = gameReducer(s, { type: 'nextLevel' });
    expect(s.phase).toBe('levelIntro');
    expect(s.levelIndex).toBe(1);
    expect(s.slips).toBe(0);
    s = playLevel(s, CORRECT, 90_000);
    s = gameReducer(s, { type: 'nextLevel' });
    s = playLevel(s, ['new', 'seen', 'seen', 'new', 'lookalike', 'new'], 200_000);
    expect(s.log.map((e) => e.passed)).toEqual([true, true, true]);
    expect(runEnded(s)).toBe(true);
    expect(gameReducer(s, { type: 'nextLevel' })).toBe(s);
    expect(gameReducer(s, { type: 'seeResults' }).phase).toBe('over');
  });

  test('slips within max_errors still pass', () => {
    const s = playLevel(playReady(), ['seen', 'new', 'seen', 'new', 'new', 'new']);
    expect(s.log[0]).toMatchObject({ slips: 2, passed: true });
  });
});

describe('pause', () => {
  test('pausing excludes the paused time from rt and later onsets', () => {
    let s = gameReducer(playReady(), { type: 'begin', now: 1000 });
    s = gameReducer(s, { type: 'pause', now: 1400 });
    expect(s.phase).toBe('paused');
    expect(nextDeadline(s)).toBeNull();
    expect(gameReducer(s, { type: 'answer', response: 'new', now: 1500 })).toBe(s);
    expect(gameReducer(s, { type: 'tick', now: 99_999 })).toBe(s);
    s = gameReducer(s, { type: 'resume', now: 11_400 }); // 10 s paused
    expect(s.phase).toBe('showing');
    expect(s.onsetAt).toBe(11_000);
    expect(s.deadline).toBe(15_000);
    s = gameReducer(s, { type: 'answer', response: 'new', now: 11_700 });
    expect(s.answers[0].rtMs).toBe(700);
    s = gameReducer(s, { type: 'tick', now: s.deadline });
    s = gameReducer(s, { type: 'tick', now: s.deadline });
    s = gameReducer(s, { type: 'answer', response: 'new', now: s.onsetAt + 100 });
    // Item 2 appeared 1000 ms (MIN_VIEW) + 250 ms (gap) after item 1, pause excluded.
    expect(s.answers[1].onsetMs).toBe(MIN_VIEW_MS + GAP_MS);
    expect(s.pausedMs).toBe(10_000);
  });

  test('pause works from ack and gap, and not on cards or the review', () => {
    let s = gameReducer(playReady(), { type: 'begin', now: 0 });
    s = gameReducer(s, { type: 'answer', response: 'new', now: 100 });
    const paused = gameReducer(s, { type: 'pause', now: 200 });
    expect(paused.pausedFrom).toBe('ack');
    const resumed = gameReducer(paused, { type: 'resume', now: 1200 });
    expect(resumed.phase).toBe('ack');
    expect(resumed.deadline).toBe(s.deadline + 1000);
    const intro = playReady();
    expect(gameReducer(intro, { type: 'pause', now: 0 })).toBe(intro);
    let review = gameReducer(gameReducer(playReady(), { type: 'begin', now: 0 }), {
      type: 'answer',
      response: 'seen',
      now: 100,
    });
    expect(gameReducer(review, { type: 'pause', now: 200 })).toBe(review);
    review = gameReducer(review, { type: 'resume', now: 300 });
    expect(review.phase).toBe('review');
  });
});

describe('practice', () => {
  const practiceItem = (s, it, now = 0) =>
    gameReducer(s, {
      type: 'practiceItem',
      item: it,
      levelIndex: s.levelIndex,
      epoch: s.epoch,
      now,
    });

  test('starts at the level easier bin and waits for its first item', () => {
    let s = createGame({ mode: 'practice', levels: [level(1), level(2, { lureBinMax: 3 })] });
    expect(s.targetBin).toBe(5);
    expect(canBegin(s)).toBe(false);
    s = gameReducer(s, { type: 'chooseLevel', levelIndex: 1 });
    expect(s.targetBin).toBe(3);
    expect(s.epoch).toBe(1);
    // An item made for the old level is dropped.
    expect(
      gameReducer(s, { type: 'practiceItem', item: ITEMS[0], levelIndex: 0, epoch: 0, now: 0 })
    ).toBe(s);
    s = practiceItem(s, ITEMS[0]);
    expect(canBegin(s)).toBe(true);
    s = gameReducer(s, { type: 'begin', now: 100 });
    expect(s.phase).toBe('showing');
    expect(s.deadline).toBeNull(); // untimed
    expect(gameReducer(s, { type: 'tick', now: 1e9 })).toBe(s);
  });

  test('two right -> one bin closer, one miss -> one bin easier', () => {
    let s = createGame({ mode: 'practice', levels: [level(1, { lureBinMax: 3 })] });
    s = practiceItem(s, ITEMS[0]);
    s = gameReducer(s, { type: 'begin', now: 0 });
    s = gameReducer(s, { type: 'answer', response: 'new', now: 100 });
    expect(s.needItem).toBe(true);
    expect(s.targetBin).toBe(3);
    s = practiceItem(s, ITEMS[1], 150);
    s = gameReducer(s, { type: 'tick', now: s.deadline });
    s = gameReducer(s, { type: 'tick', now: s.deadline });
    expect(currentItem(s)).toBe(ITEMS[1]);
    s = gameReducer(s, { type: 'answer', response: 'new', now: s.onsetAt + 100 });
    expect(s.targetBin).toBe(2);
    expect(s.streak).toBe(0);
    s = practiceItem(s, ITEMS[2], s.answeredAt + 10);
    s = gameReducer(s, { type: 'tick', now: s.deadline });
    s = gameReducer(s, { type: 'tick', now: s.deadline });
    s = gameReducer(s, { type: 'answer', response: 'new', now: s.onsetAt + 100 }); // repeat -> miss
    expect(s.phase).toBe('review');
    expect(s.targetBin).toBe(3);
    expect(s.practiceTotal).toBe(3);
    expect(s.practiceCorrect).toBe(2);
  });

  test('the bin stays within 1..5', () => {
    let s = createGame({ mode: 'practice', levels: [level(1, { lureBinMax: 1 })] });
    expect(s.targetBin).toBe(1);
    s = practiceItem(s, ITEMS[0]);
    s = gameReducer(s, { type: 'begin', now: 0 });
    s = gameReducer(s, { type: 'answer', response: 'new', now: 100 });
    s = practiceItem(s, ITEMS[1], 100);
    s = gameReducer(s, { type: 'tick', now: s.deadline });
    s = gameReducer(s, { type: 'tick', now: s.deadline });
    s = gameReducer(s, { type: 'answer', response: 'new', now: s.onsetAt + 10 });
    expect(s.targetBin).toBe(1);
    expect(practiceStartBin({ lureBinMax: 9 })).toBe(5);
    expect(practiceStartBin({})).toBe(5);
  });

  test('a gap waits for a late item, which then shows at once', () => {
    let s = createGame({ mode: 'practice', levels: [level(1)] });
    s = practiceItem(s, ITEMS[0]);
    s = gameReducer(s, { type: 'begin', now: 0 });
    s = gameReducer(s, { type: 'answer', response: 'new', now: 100 });
    s = gameReducer(s, { type: 'tick', now: s.deadline });
    s = gameReducer(s, { type: 'tick', now: s.deadline });
    expect(s.phase).toBe('gap');
    expect(s.waiting).toBe(true);
    s = practiceItem(s, ITEMS[1], 5000);
    expect(s.phase).toBe('showing');
    expect(s.onsetAt).toBe(5000);
  });

  test('keeps only the last PRACTICE_KEEP items and answers', () => {
    let s = createGame({ mode: 'practice', levels: [level(1)] });
    s = practiceItem(s, item(1, 'new'));
    s = gameReducer(s, { type: 'begin', now: 0 });
    for (let i = 2; i <= PRACTICE_KEEP + 30; i++) {
      s = gameReducer(s, { type: 'answer', response: 'new', now: s.onsetAt + 50 });
      s = practiceItem(s, item(i, 'new'), s.answeredAt);
      s = gameReducer(s, { type: 'tick', now: s.deadline });
      s = gameReducer(s, { type: 'tick', now: s.deadline });
      expect(s.phase).toBe('showing');
    }
    expect(s.items).toHaveLength(PRACTICE_KEEP);
    expect(s.answers).toHaveLength(PRACTICE_KEEP - 1);
    expect(currentItem(s).index).toBe(PRACTICE_KEEP + 30);
    expect(findItem(s, PRACTICE_KEEP + 29).index).toBe(PRACTICE_KEEP + 29);
    expect(findItem(s, 1)).toBeNull();
  });

  test('the menu returns to the picker and invalidates pending items', () => {
    let s = createGame({ mode: 'practice', levels: [level(1)] });
    s = practiceItem(s, ITEMS[0]);
    s = gameReducer(s, { type: 'begin', now: 0 });
    s = gameReducer(s, { type: 'practiceMenu' });
    expect(s.phase).toBe('levelIntro');
    expect(s.items).toEqual([]);
    expect(s.pending).toBeNull();
    expect(s.epoch).toBe(1);
  });
});

describe('tutorial', () => {
  test('every item waits for Next; the last one ends on the over card', () => {
    let s = createGame({ mode: 'tutorial', items: ITEMS.slice(0, 2) });
    expect(canBegin(s)).toBe(true);
    s = gameReducer(s, { type: 'begin', now: 0 });
    expect(s.deadline).toBeNull();
    s = gameReducer(s, { type: 'answer', response: 'new', now: 3000 });
    expect(s.phase).toBe('ack');
    expect(gameReducer(s, { type: 'continue', now: 3100 })).toBe(s);
    s = gameReducer(s, { type: 'tick', now: 3000 + ACK_MS });
    expect(s.armed).toBe(true);
    expect(gameReducer(s, { type: 'tick', now: 99_999 })).toBe(s);
    s = gameReducer(s, { type: 'continue', now: 4000 });
    expect(s.phase).toBe('gap');
    s = gameReducer(s, { type: 'tick', now: s.deadline });
    s = gameReducer(s, { type: 'answer', response: 'seen', now: s.onsetAt + 10 });
    expect(s.phase).toBe('review');
    s = gameReducer(s, { type: 'tick', now: s.deadline });
    s = gameReducer(s, { type: 'continue', now: s.answeredAt + 1000 });
    expect(s.phase).toBe('over');
  });

  test('skip jumps to the end card', () => {
    const s = createGame({ mode: 'tutorial', items: ITEMS });
    expect(gameReducer(s, { type: 'skip' }).phase).toBe('over');
  });
});

describe('stats and snapshot', () => {
  test('levelStats counts right answers, timeouts and lures by bin', () => {
    const answers = [
      { response: 'new', rtMs: 600 },
      { response: 'new', rtMs: 800 },
      { response: 'lookalike', rtMs: 900 },
      { response: null, rtMs: null },
      { response: 'lookalike', rtMs: 700 },
      { response: 'new', rtMs: 500 },
    ];
    const st = levelStats(ITEMS, answers);
    expect(st).toMatchObject({ total: 6, right: 4, slips: 2, timeouts: 1, meanRtMs: 650 });
    expect(st.byType.repeat).toEqual({ right: 0, total: 1 });
    expect(st.lureByBin).toEqual([{ bin: 4, caught: 1, total: 1 }]);
  });

  test('runStats adds up levels and finds the highest passed', () => {
    const s = playLevel(playReady(), CORRECT);
    const t = runStats(s.log);
    expect(t).toMatchObject({ levelsPlayed: 1, levelsPassed: 1, highestPassed: 1, right: 6 });
  });

  test('hookSnapshot exposes the creature on screen', () => {
    let s = gameReducer(playReady(), { type: 'begin', now: 1234 });
    const snap = hookSnapshot(s, { playId: 9, sessionId: 8, runSeed: 7 });
    expect(snap).toEqual({
      phase: 'showing',
      mode: 'play',
      levelNumber: 1,
      levelId: 501,
      itemIndex: 1,
      itemCount: ITEMS.length,
      expected: 'new',
      itemType: 'new',
      bin: null,
      code: ITEMS[0].code,
      key: 'k1',
      slips: 0,
      maxErrors: 2,
      failed: false,
      playId: 9,
      sessionId: 8,
      runSeed: 7,
      onsetPerf: 1234,
    });
    s = gameReducer(s, { type: 'answer', response: 'new', now: 1300 });
    s = gameReducer(s, { type: 'tick', now: s.deadline });
    expect(hookSnapshot(s).expected).toBeNull(); // the gap shows nothing
  });
});
