/**
 * The Lookalikes trial loop as a pure reducer (no DOM, no clock, no engine imports).
 *
 * Phases: levelIntro -> showing -> (ack | review) -> gap -> showing ... -> levelDone ->
 * (levelIntro | over), plus paused (from showing, ack or gap).
 *
 * Every timed action carries `now`, a monotonic time in ms (performance.now() or an event's
 * timeStamp). The reducer keeps its own times on the game clock: on resume it moves every stored
 * time forward by the paused span, so onsets, answer times and deadlines all exclude pauses.
 *
 * Modes:
 *   play      the scored run: timed, slips counted, a failed level is played to the end.
 *   practice  untimed, feedback on every answer, the lure bin adapts, only the last
 *             PRACTICE_KEEP answers are kept, nothing is saved.
 *   tutorial  a fixed script of items, untimed, the player moves on with Next after each one.
 *
 * Items are StreamItems (stream.js): { index, type, role, creature, code, ref, bin, lag,
 * eligible, expected, key }. Correct means `response === item.expected`; a timeout is a slip.
 */

/** Stamp time after a correct answer. */
export const ACK_MS = 250;
/** The blank between two creatures. */
export const GAP_MS = 250;
/** The next creature never appears before the current one's onset + this. */
export const MIN_VIEW_MS = 1000;
/** A review card's Continue (and a tutorial Next) is enabled this long after it appears. */
export const REVIEW_ARM_MS = 600;
/** Practice keeps only this many recent items and answers. */
export const PRACTICE_KEEP = 50;
export const CLOSEST_BIN = 1;
export const FARTHEST_BIN = 5;

/** Answer bar order: different -> identical. */
export const RESPONSES = Object.freeze(['new', 'lookalike', 'seen']);

const MODES = new Set(['play', 'practice', 'tutorial']);
const PAUSABLE = new Set(['showing', 'ack', 'gap']);

const clampBin = (bin) => Math.min(FARTHEST_BIN, Math.max(CLOSEST_BIN, bin));

/** Practice starts at the level's easier lure bin. */
export function practiceStartBin(level) {
  const bin = Number(level?.lureBinMax ?? FARTHEST_BIN);
  return Number.isFinite(bin) ? clampBin(Math.round(bin)) : FARTHEST_BIN;
}

/**
 * A new game in the levelIntro phase.
 *
 * @param {{ mode?: 'play' | 'practice' | 'tutorial', levels?: object[], levelIndex?: number,
 *   items?: object[] }} options `levels` are parsed level settings (camelCase, with levelId and
 *   levelNumber); `items` is the tutorial script.
 */
export function createGame({ mode = 'play', levels = [], levelIndex = 0, items = [] } = {}) {
  if (!MODES.has(mode)) throw new Error(`Unknown Lookalikes mode: ${String(mode)}`);
  return {
    mode,
    phase: 'levelIntro',
    levels,
    levelIndex,
    streams: mode === 'play' ? levels.map(() => null) : [],
    buildError: null,
    items: mode === 'tutorial' ? items : [],
    index: 0,
    answers: [],
    slips: 0,
    failed: false,
    levelStartAt: null,
    levelStartedWall: null,
    onsetAt: null,
    answeredAt: null,
    deadline: null,
    armed: false,
    feedback: null,
    pausedFrom: null,
    pausedAt: null,
    pausedMs: 0,
    log: [],
    // practice only
    targetBin: mode === 'practice' ? practiceStartBin(levels[levelIndex]) : null,
    streak: 0,
    pending: null,
    needItem: false,
    waiting: false,
    epoch: 0,
    practiceTotal: 0,
    practiceCorrect: 0,
  };
}

/** The level being played (or offered), or null. */
export function currentLevel(state) {
  return state.levels[state.levelIndex] ?? null;
}

/** The answer window in ms, or null when untimed (practice and tutorial). */
export function windowMs(state) {
  if (state.mode !== 'play') return null;
  return currentLevel(state)?.timeLimit ?? null;
}

/** The item on screen, just answered, or under review; null on the cards. */
export function currentItem(state) {
  if (state.phase === 'levelIntro' || state.phase === 'levelDone' || state.phase === 'over') {
    return null;
  }
  return state.items[state.index] ?? null;
}

/** The item that will be shown next, if it is known already (for preloading). */
export function upcomingItem(state) {
  if (state.mode === 'practice') return state.pending;
  if (state.phase === 'levelIntro') {
    const items = state.mode === 'play' ? state.streams[state.levelIndex] : state.items;
    return items?.[0] ?? null;
  }
  return state.items[state.index + 1] ?? null;
}

/** An item of the current level (or practice window) by its 1-based stream index. */
export function findItem(state, itemIndex) {
  if (itemIndex === null || itemIndex === undefined) return null;
  const direct = state.items[itemIndex - 1];
  if (direct && direct.index === itemIndex) return direct;
  return state.items.find((it) => it.index === itemIndex) ?? null;
}

/** The time of the next timed transition, or null if nothing is due. */
export function nextDeadline(state) {
  return state.phase === 'paused' ? null : state.deadline;
}

export function canPause(state) {
  return PAUSABLE.has(state.phase);
}

/** True when Begin can start the level now (its items are ready). */
export function canBegin(state) {
  if (state.phase !== 'levelIntro') return false;
  if (state.mode === 'play') return Boolean(state.streams[state.levelIndex]?.length);
  if (state.mode === 'tutorial') return state.items.length > 0;
  return state.pending !== null;
}

/** True after the level that ends the run: a failed level or the last one. */
export function runEnded(state) {
  const last = state.log.at(-1);
  if (!last) return false;
  return !last.passed || last.levelIndex >= state.levels.length - 1;
}

function untilNextItem(state, now) {
  const win = windowMs(state);
  return win === null ? null : now + win;
}

function startLevel(state, items, action) {
  return {
    ...state,
    phase: 'showing',
    items,
    index: 0,
    answers: [],
    slips: 0,
    failed: false,
    levelStartAt: action.now,
    levelStartedWall: action.wall ?? null,
    onsetAt: action.now,
    answeredAt: null,
    deadline: untilNextItem(state, action.now),
    armed: false,
    feedback: null,
    pausedMs: 0,
  };
}

function adaptBin(state, correct) {
  if (!correct) {
    return { ...state, streak: 0, targetBin: clampBin(state.targetBin + 1) };
  }
  const streak = state.streak + 1;
  if (streak >= 2) return { ...state, streak: 0, targetBin: clampBin(state.targetBin - 1) };
  return { ...state, streak };
}

// Records the answer to the item on screen. `response` null is a timeout; `at` is the answer's
// time (for rt), `now` the time the reducer handles it (for the next deadline).
function respond(state, response, at, input, now) {
  const item = state.items[state.index];
  const correct = response !== null && response === item.expected;
  const answer = {
    response,
    rtMs: response === null ? null : Math.max(0, Math.round(at - state.onsetAt)),
    onsetMs: Math.max(0, Math.round(state.onsetAt - state.levelStartAt)),
    input: response === null ? null : (input ?? null),
  };
  let next = {
    ...state,
    answers: [...state.answers, answer],
    answeredAt: at,
    armed: false,
    feedback: {
      position: state.index,
      itemIndex: item.index,
      key: item.key,
      response,
      expected: item.expected,
      correct,
      timedOut: response === null,
    },
  };
  if (state.mode === 'practice') {
    next = adaptBin(next, correct);
    next.needItem = true;
    next.practiceTotal = state.practiceTotal + 1;
    next.practiceCorrect = state.practiceCorrect + (correct ? 1 : 0);
  }
  if (correct) {
    const deadline =
      state.mode === 'tutorial'
        ? now + ACK_MS
        : Math.max(now + ACK_MS, state.onsetAt + MIN_VIEW_MS);
    return { ...next, phase: 'ack', deadline };
  }
  const slips = state.slips + 1;
  const maxErrors = state.mode === 'play' ? (currentLevel(state)?.maxErrors ?? 0) : Infinity;
  return {
    ...next,
    phase: 'review',
    slips,
    failed: state.failed || slips > maxErrors,
    deadline: now + REVIEW_ARM_MS,
  };
}

function finishLevel(state) {
  const level = currentLevel(state);
  const passed = state.slips <= (level?.maxErrors ?? 0);
  const entry = {
    levelIndex: state.levelIndex,
    levelNumber: level?.levelNumber ?? state.levelIndex + 1,
    levelId: level?.levelId ?? null,
    maxErrors: level?.maxErrors ?? 0,
    items: state.items,
    answers: state.answers,
    slips: state.slips,
    passed,
    startedWall: state.levelStartedWall,
  };
  return {
    ...state,
    phase: 'levelDone',
    deadline: null,
    armed: false,
    log: [...state.log, entry],
  };
}

// After an item's stamp or review: the gap before the next item, or the end of the level.
function afterItem(state, now) {
  const last = state.mode !== 'practice' && state.index >= state.items.length - 1;
  if (last) {
    if (state.mode === 'play') return finishLevel(state);
    return { ...state, phase: 'over', deadline: null, armed: false };
  }
  return { ...state, phase: 'gap', deadline: now + GAP_MS, armed: false };
}

function showNext(state, now) {
  if (state.mode === 'practice') {
    if (!state.pending) return { ...state, deadline: null, waiting: true };
    let items = [...state.items, state.pending];
    let answers = state.answers;
    if (items.length > PRACTICE_KEEP) {
      const drop = items.length - PRACTICE_KEEP;
      items = items.slice(drop);
      answers = answers.slice(drop);
    }
    return {
      ...state,
      phase: 'showing',
      items,
      answers,
      index: items.length - 1,
      pending: null,
      waiting: false,
      onsetAt: now,
      answeredAt: null,
      deadline: null,
      feedback: null,
      armed: false,
    };
  }
  return {
    ...state,
    phase: 'showing',
    index: state.index + 1,
    onsetAt: now,
    answeredAt: null,
    deadline: untilNextItem(state, now),
    feedback: null,
    armed: false,
  };
}

function resetForIntro(state) {
  return {
    ...state,
    phase: 'levelIntro',
    items: state.mode === 'tutorial' ? state.items : [],
    index: 0,
    answers: [],
    slips: 0,
    failed: false,
    levelStartAt: null,
    levelStartedWall: null,
    onsetAt: null,
    answeredAt: null,
    deadline: null,
    armed: false,
    feedback: null,
    pausedFrom: null,
    pausedAt: null,
    waiting: false,
  };
}

/**
 * @param {object} state Current state (never mutated).
 * @param {object} action One of:
 *   { type: 'levelBuilt', levelIndex, items }            play: a level's stream is ready
 *   { type: 'buildFailed', levelIndex, message }         play: it could not be built
 *   { type: 'retryBuild' }                               play: clear that error to try again
 *   { type: 'practiceItem', item, levelIndex, epoch, now } practice: the next item is ready
 *   { type: 'chooseLevel', levelIndex }                  practice: pick a level on the intro
 *   { type: 'practiceMenu' }                             practice: back to the level picker
 *   { type: 'begin', now, wall }                         start the level (wall = Date.now())
 *   { type: 'answer', response, now, input }             'new' | 'lookalike' | 'seen'
 *   { type: 'tick', now }                                a deadline may have passed
 *   { type: 'continue', now }                            review Continue / tutorial Next
 *   { type: 'nextLevel' } | { type: 'seeResults' }       on the level-done card
 *   { type: 'pause', now } | { type: 'resume', now }
 *   { type: 'skip' }                                     tutorial: jump to the end card
 * @returns {object} The next state (the same object when nothing changed).
 */
export function gameReducer(state, action) {
  switch (action.type) {
    case 'levelBuilt': {
      if (state.mode !== 'play') return state;
      const i = action.levelIndex;
      if (!(i >= 0 && i < state.streams.length) || state.streams[i] !== null) return state;
      if (!Array.isArray(action.items) || action.items.length === 0) return state;
      const streams = [...state.streams];
      streams[i] = action.items;
      return { ...state, streams, buildError: null };
    }
    case 'buildFailed':
      if (state.mode !== 'play') return state;
      return { ...state, buildError: { levelIndex: action.levelIndex, message: action.message } };
    case 'retryBuild':
      return state.buildError ? { ...state, buildError: null } : state;

    case 'practiceItem': {
      if (state.mode !== 'practice' || !action.item) return state;
      if (action.levelIndex !== state.levelIndex || (action.epoch ?? 0) !== state.epoch) {
        return state;
      }
      if (state.pending) return state;
      const next = { ...state, pending: action.item, needItem: false };
      if (state.phase === 'gap' && state.waiting) return showNext(next, action.now);
      return next;
    }
    case 'chooseLevel': {
      if (state.mode !== 'practice' || state.phase !== 'levelIntro') return state;
      const i = action.levelIndex;
      if (!(i >= 0 && i < state.levels.length) || i === state.levelIndex) return state;
      return {
        ...state,
        levelIndex: i,
        targetBin: practiceStartBin(state.levels[i]),
        streak: 0,
        pending: null,
        needItem: false,
        epoch: state.epoch + 1,
      };
    }
    case 'practiceMenu': {
      if (state.mode !== 'practice' || state.phase === 'levelIntro') return state;
      return {
        ...resetForIntro(state),
        pending: null,
        needItem: false,
        streak: 0,
        targetBin: practiceStartBin(currentLevel(state)),
        epoch: state.epoch + 1,
      };
    }

    case 'begin': {
      if (!canBegin(state)) return state;
      if (state.mode === 'play') return startLevel(state, state.streams[state.levelIndex], action);
      if (state.mode === 'tutorial') return startLevel(state, state.items, action);
      return startLevel({ ...state, pending: null, needItem: false }, [state.pending], action);
    }

    case 'answer': {
      if (state.phase !== 'showing' || !RESPONSES.includes(action.response)) return state;
      const at = action.now;
      // A press from before this creature appeared (during the gap) is not an answer to it.
      if (!(at >= state.onsetAt)) return state;
      const win = windowMs(state);
      if (win !== null && at - state.onsetAt > win) {
        return respond(state, null, state.onsetAt + win, null, at);
      }
      return respond(state, action.response, at, action.input, at);
    }

    case 'tick': {
      if (state.phase === 'paused' || state.deadline === null || action.now < state.deadline) {
        return state;
      }
      const now = action.now;
      switch (state.phase) {
        case 'showing':
          return respond(state, null, state.deadline, null, now);
        case 'ack':
          if (state.mode === 'tutorial') return { ...state, armed: true, deadline: null };
          return afterItem(state, now);
        case 'review':
          return { ...state, armed: true, deadline: null };
        case 'gap':
          return showNext(state, now);
        default:
          return state;
      }
    }

    case 'continue': {
      if (!state.armed) return state;
      if (state.phase === 'review' || (state.phase === 'ack' && state.mode === 'tutorial')) {
        return afterItem(state, action.now);
      }
      return state;
    }

    case 'nextLevel': {
      if (state.mode !== 'play' || state.phase !== 'levelDone' || runEnded(state)) return state;
      return { ...resetForIntro(state), levelIndex: state.levelIndex + 1 };
    }
    case 'seeResults': {
      if (state.mode !== 'play' || state.phase !== 'levelDone' || !runEnded(state)) return state;
      return { ...state, phase: 'over' };
    }

    case 'pause': {
      if (!PAUSABLE.has(state.phase)) return state;
      return { ...state, phase: 'paused', pausedFrom: state.phase, pausedAt: action.now };
    }
    case 'resume': {
      if (state.phase !== 'paused') return state;
      const shift = Math.max(0, action.now - state.pausedAt);
      const move = (t) => (t === null ? null : t + shift);
      const resumed = {
        ...state,
        phase: state.pausedFrom,
        pausedFrom: null,
        pausedAt: null,
        pausedMs: state.pausedMs + shift,
        onsetAt: move(state.onsetAt),
        levelStartAt: move(state.levelStartAt),
        answeredAt: move(state.answeredAt),
        deadline: move(state.deadline),
      };
      // Practice: the next item arrived while paused in a gap that had already run out.
      if (resumed.phase === 'gap' && resumed.waiting && resumed.pending) {
        return showNext(resumed, action.now);
      }
      return resumed;
    }

    case 'skip':
      if (state.mode !== 'tutorial' || state.phase === 'over') return state;
      return { ...state, phase: 'over', deadline: null, armed: false, pausedFrom: null };

    default:
      return state;
  }
}

/**
 * Display numbers for one finished level (or any items with their answers).
 *
 * @returns {{ total: number, right: number, slips: number, timeouts: number,
 *   meanRtMs: number | null, byType: object, lureByBin: Array<{ bin, caught, total }> }}
 *   `lureByBin` runs from the farthest bin (5) to the closest (1), bins with lures only.
 */
export function levelStats(items, answers) {
  const byType = {
    new: { right: 0, total: 0 },
    repeat: { right: 0, total: 0 },
    lure: { right: 0, total: 0 },
  };
  const bins = new Map();
  let right = 0;
  let timeouts = 0;
  let rtSum = 0;
  let rtCount = 0;
  answers.forEach((answer, i) => {
    const item = items[i];
    if (!item || !answer) return;
    const ok = answer.response !== null && answer.response === item.expected;
    if (ok) right += 1;
    if (answer.response === null) timeouts += 1;
    if (ok && answer.rtMs !== null) {
      rtSum += answer.rtMs;
      rtCount += 1;
    }
    const t = byType[item.type];
    if (t) {
      t.total += 1;
      if (ok) t.right += 1;
    }
    if (item.type === 'lure' && item.bin !== null && item.bin !== undefined) {
      const b = bins.get(item.bin) ?? { bin: item.bin, caught: 0, total: 0 };
      b.total += 1;
      if (ok) b.caught += 1;
      bins.set(item.bin, b);
    }
  });
  const total = Math.min(items.length, answers.length);
  return {
    total,
    right,
    slips: total - right,
    timeouts,
    meanRtMs: rtCount ? Math.round(rtSum / rtCount) : null,
    byType,
    lureByBin: [...bins.values()].sort((a, b) => b.bin - a.bin),
  };
}

/** Totals over a whole run's log, for the summary. */
export function runStats(log) {
  const merged = { items: [], answers: [] };
  for (const entry of log) {
    merged.items.push(...entry.items);
    merged.answers.push(...entry.answers);
  }
  const stats = levelStats(merged.items, merged.answers);
  const passed = log.filter((e) => e.passed).length;
  const highest = log.reduce((best, e) => (e.passed ? Math.max(best, e.levelNumber) : best), 0);
  return { ...stats, levelsPlayed: log.length, levelsPassed: passed, highestPassed: highest };
}

/**
 * The test-hook snapshot (window.__LOOKALIKES__.getState()).
 *
 * `onsetPerf` is the current creature's onset on the performance.now() clock, moved forward by
 * any pause since, so `performance.now() - onsetPerf` is the time it has been visible.
 */
export function hookSnapshot(state, { playId = null, sessionId = null, runSeed = null } = {}) {
  const level = currentLevel(state);
  const live =
    state.phase === 'showing' ||
    state.phase === 'ack' ||
    state.phase === 'review' ||
    (state.phase === 'paused' && (state.pausedFrom === 'showing' || state.pausedFrom === 'ack'));
  const item = live ? (state.items[state.index] ?? null) : null;
  let itemCount = null;
  if (state.mode === 'tutorial') itemCount = state.items.length;
  else if (state.mode === 'play') {
    itemCount = state.items.length || state.streams[state.levelIndex]?.length || null;
  }
  return {
    phase: state.phase,
    mode: state.mode,
    levelNumber: state.mode === 'tutorial' ? null : (level?.levelNumber ?? null),
    levelId: state.mode === 'play' ? (level?.levelId ?? null) : null,
    itemIndex: item ? item.index : null,
    itemCount,
    expected: item ? item.expected : null,
    itemType: item ? item.type : null,
    bin: item ? (item.bin ?? null) : null,
    code: item ? item.code : null,
    key: item ? item.key : null,
    slips: state.slips,
    maxErrors: state.mode === 'play' ? (level?.maxErrors ?? null) : null,
    failed: state.failed,
    playId,
    sessionId,
    runSeed,
    onsetPerf: item ? state.onsetAt : null,
  };
}
