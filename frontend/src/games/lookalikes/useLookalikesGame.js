import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { createRng } from '../drift/random.js';
import { canPause, createGame, gameReducer, nextDeadline } from './gameMachine.js';
import { buildLevel, createPracticeStream } from './stream.js';

// Level streams are built in a Web Worker, so no build ever blocks the page. A finished stream is
// handed to the reducer only while no creature is on a clock (L1 is the exception). Without
// Workers (or if one fails) they are built on the main thread in idle time, in those phases only.
const BUILD_PHASES = new Set(['levelIntro', 'review', 'levelDone', 'paused']);
const IDLE_TIMEOUT_MS = 400;
const BUILD_RETRIES = 3;
const FAMILY_COUNT = 8;
const WORKERS = typeof Worker === 'function';

const KEY_RESPONSES = {
  1: 'new',
  n: 'new',
  2: 'lookalike',
  l: 'lookalike',
  3: 'seen',
  s: 'seen',
};

/** The answer for a key press (1/2/3 on the top row or keypad, or N/L/S), or null. */
export function responseForKey(event) {
  const digit = /^(?:Digit|Numpad)([1-3])$/.exec(event.code ?? '');
  if (digit) return KEY_RESPONSES[digit[1]];
  return KEY_RESPONSES[String(event.key ?? '').toLowerCase()] ?? null;
}

/** True when focus is in a form field, where letters must type rather than answer. */
export function isTypingTarget(el) {
  return Boolean(el && (el.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)));
}

/**
 * An event's time on the performance.now() clock; falls back to now if the browser's timeStamp
 * looks like it uses another origin.
 */
export function eventTime(event) {
  const now = performance.now();
  const t = event?.timeStamp;
  return Number.isFinite(t) && t > 0 && t <= now && now - t < 1000 ? t : now;
}

/** Runs `fn` when the browser is idle (or soon, without requestIdleCallback). */
function whenIdle(fn, timeout = IDLE_TIMEOUT_MS) {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(fn, { timeout });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(fn, 16);
  return () => window.clearTimeout(id);
}

/** Runs `fn` in its own task as soon as possible (never inside the current event). */
function soon(fn) {
  const id = window.setTimeout(fn, 0);
  return () => window.clearTimeout(id);
}

/** The families a practice level uses: a seeded pick of `familyCount` of the 8. */
export function practiceFamilies(seed, familyCount) {
  const all = Array.from({ length: FAMILY_COUNT }, (_, i) => i);
  const count = Math.min(FAMILY_COUNT, Math.max(1, Math.round(familyCount || FAMILY_COUNT)));
  return createRng(seed)
    .shuffle(all)
    .slice(0, count)
    .sort((a, b) => a - b);
}

/**
 * Runs one Lookalikes game (a scored run, practice or the tutorial) on gameMachine.
 *
 * Time reaches the reducer only through actions: one setTimeout aimed at the next deadline,
 * the timeStamp of each answer, and pause/resume. Levels are built ahead in idle time and
 * practice items right after each answer, so a click never generates anything.
 *
 * @param {{ mode: 'play' | 'practice' | 'tutorial', levels?: object[], runSeed?: number,
 *   items?: object[], active?: boolean }} options `items` is the tutorial script; `active`
 *   false detaches the keyboard (e.g. while another layer has focus).
 */
export function useLookalikesGame({ mode, levels = [], runSeed = 1, items = [], active = true }) {
  const [state, dispatch] = useReducer(gameReducer, undefined, () =>
    createGame({ mode, levels, items })
  );
  // Listeners read the latest state from here, so they are attached once.
  const stateRef = useRef(state);
  stateRef.current = state;

  // ---- the one timer ------------------------------------------------------------------------
  const wake = nextDeadline(state);
  useEffect(() => {
    if (wake === null || wake === undefined) return undefined;
    let timer = 0;
    const fire = () => {
      const now = performance.now();
      if (now < wake) {
        timer = window.setTimeout(fire, Math.ceil(wake - now));
        return;
      }
      dispatch({ type: 'tick', now });
    };
    timer = window.setTimeout(fire, Math.max(0, Math.ceil(wake - performance.now())));
    return () => window.clearTimeout(timer);
  }, [wake]);

  // ---- scored levels, built ahead -------------------------------------------------------------
  const nextToBuild = mode === 'play' ? state.streams.findIndex((s) => s === null) : -1;
  const buildFailed = state.buildError !== null;
  const [workerFailed, setWorkerFailed] = useState(!WORKERS);
  const viaWorker = !workerFailed;
  const mayBuild =
    nextToBuild >= 0 &&
    !buildFailed &&
    (viaWorker || nextToBuild === 0 || BUILD_PHASES.has(state.phase));
  const failuresRef = useRef(0); // builds that threw, so a retry moves on to fresh seeds
  const readyRef = useRef(null); // a stream the worker finished, waiting for a quiet phase
  const flushReady = useCallback(() => {
    const ready = readyRef.current;
    if (!ready) return;
    if (ready.levelIndex !== 0 && !BUILD_PHASES.has(stateRef.current.phase)) return;
    readyRef.current = null;
    dispatch({ type: 'levelBuilt', levelIndex: ready.levelIndex, items: ready.items });
  }, []);
  useEffect(() => {
    flushReady();
  }, [state.phase, flushReady]);
  useEffect(() => {
    if (!mayBuild) return undefined;
    const k = nextToBuild;
    const history = [];
    for (let i = 0; i < k; i++)
      for (const it of stateRef.current.streams[i] ?? []) history.push(it.code);
    if (viaWorker) {
      let worker = null;
      try {
        worker = new Worker(new URL('./buildWorker.js', import.meta.url), { type: 'module' });
      } catch {
        setWorkerFailed(true);
        return undefined;
      }
      worker.onmessage = (event) => {
        worker.terminate();
        if (event.data.items) {
          readyRef.current = { levelIndex: k, items: event.data.items };
          flushReady();
        } else {
          setWorkerFailed(true); // the main-thread path retries and reports the error
        }
      };
      worker.onerror = () => {
        worker.terminate();
        setWorkerFailed(true);
      };
      worker.postMessage({ runSeed, level: levels[k], history });
      return () => worker.terminate();
    }
    const run = () => {
      let error = null;
      for (let attempt = 0; attempt < BUILD_RETRIES; attempt++) {
        // Only if the builder ever throws: try a nearby seed, still deterministic.
        const shift = failuresRef.current;
        const seed = shift === 0 ? runSeed : (runSeed + shift * 0x9e3779b1) >>> 0;
        try {
          const built = buildLevel({ runSeed: seed, level: levels[k], history });
          dispatch({ type: 'levelBuilt', levelIndex: k, items: built.items });
          return;
        } catch (e) {
          error = e;
          failuresRef.current += 1;
        }
      }
      dispatch({ type: 'buildFailed', levelIndex: k, message: error?.message || String(error) });
    };
    return k === 0 ? soon(run) : whenIdle(run);
  }, [mayBuild, nextToBuild, levels, runSeed, viaWorker, flushReady]);

  const retryBuild = useCallback(() => dispatch({ type: 'retryBuild' }), []);

  // ---- practice items, one after each answer --------------------------------------------------
  const streamRef = useRef(null); // { levelIndex, epoch, stream }
  const wantItem =
    mode === 'practice' &&
    state.pending === null &&
    (state.needItem || (state.phase === 'levelIntro' && levels.length > 0));
  const { levelIndex, epoch, targetBin } = state;
  useEffect(() => {
    if (!wantItem) return undefined;
    return whenIdle(() => {
      const level = levels[levelIndex];
      const cached = streamRef.current;
      if (!cached || cached.levelIndex !== levelIndex || cached.epoch !== epoch) {
        const seed = (runSeed + 7919 * (levelIndex + 1) + 104729 * epoch) >>> 0;
        streamRef.current = {
          levelIndex,
          epoch,
          stream: createPracticeStream(seed, {
            lagMin: level.lagMin,
            lagMax: level.lagMax,
            families: practiceFamilies(seed, level.familyCount),
          }),
        };
      }
      const item = streamRef.current.stream.next(targetBin);
      dispatch({ type: 'practiceItem', item, levelIndex, epoch, now: performance.now() });
    }, 150);
  }, [wantItem, levels, levelIndex, epoch, targetBin, runSeed]);

  // ---- actions --------------------------------------------------------------------------------
  const begin = useCallback(
    () => dispatch({ type: 'begin', now: performance.now(), wall: Date.now() }),
    []
  );
  const answer = useCallback(
    (response, now, input) =>
      dispatch({ type: 'answer', response, now: now ?? performance.now(), input }),
    []
  );
  const proceed = useCallback(() => dispatch({ type: 'continue', now: performance.now() }), []);
  const nextLevel = useCallback(() => dispatch({ type: 'nextLevel' }), []);
  const seeResults = useCallback(() => dispatch({ type: 'seeResults' }), []);
  const pause = useCallback(() => dispatch({ type: 'pause', now: performance.now() }), []);
  const resume = useCallback(() => dispatch({ type: 'resume', now: performance.now() }), []);
  const chooseLevel = useCallback((i) => dispatch({ type: 'chooseLevel', levelIndex: i }), []);
  const practiceMenu = useCallback(() => dispatch({ type: 'practiceMenu' }), []);
  const skip = useCallback(() => dispatch({ type: 'skip' }), []);

  // ---- keyboard: 1/2/3 and N/L/S answer, Esc pauses and resumes ------------------------------
  useEffect(() => {
    if (!active) return undefined;
    function onKeyDown(e) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      const s = stateRef.current;
      if (e.key === 'Escape') {
        if (s.phase === 'paused') {
          e.preventDefault();
          dispatch({ type: 'resume', now: performance.now() });
        } else if (canPause(s)) {
          e.preventDefault();
          dispatch({ type: 'pause', now: performance.now() });
        }
        return;
      }
      const response = responseForKey(e);
      if (!response) return;
      e.preventDefault();
      if (e.repeat || s.phase !== 'showing') return;
      dispatch({ type: 'answer', response, now: eventTime(e), input: 'key' });
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active]);

  // ---- hiding the tab pauses; showing it again catches up any late timer ---------------------
  useEffect(() => {
    function onVisibility() {
      const now = performance.now();
      if (document.visibilityState === 'hidden') dispatch({ type: 'pause', now });
      else dispatch({ type: 'tick', now });
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  return useMemo(
    () => ({
      state,
      begin,
      answer,
      proceed,
      nextLevel,
      seeResults,
      pause,
      resume,
      chooseLevel,
      practiceMenu,
      skip,
      retryBuild,
    }),
    [
      state,
      begin,
      answer,
      proceed,
      nextLevel,
      seeResults,
      pause,
      resume,
      chooseLevel,
      practiceMenu,
      skip,
      retryBuild,
    ]
  );
}
