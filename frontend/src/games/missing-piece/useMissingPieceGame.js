import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { createGame, gameReducer, nextWakeAt } from './gameMachine.js';

const NAV_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']);

/** The option index for keys 1–8 (top row or keypad, by physical key), or -1. */
export function optionIndexForKey(event) {
  const match = /^(?:Digit|Numpad)([1-8])$/.exec(event.code ?? '');
  if (match) return Number(match[1]) - 1;
  return /^[1-8]$/.test(event.key) ? Number(event.key) - 1 : -1;
}

/** True when focus is in a form field, where number keys must type rather than answer. */
export function isTypingTarget(el) {
  return Boolean(el && (el.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)));
}

/** True when focus is on something Enter or Space already activates. */
export function isActivatable(el) {
  return Boolean(el?.closest?.('button, a[href], summary, [role="button"]'));
}

/**
 * Arrow keys, Home and End move focus among the option buttons inside `root`: left/right by
 * one, up/down by a row, wrapping. Returns true if it moved focus.
 */
export function moveOptionFocus(root, key) {
  const buttons = root ? [...root.querySelectorAll('button[data-mp-option]')] : [];
  if (!buttons.length) return false;
  const n = buttons.length;
  const current = buttons.indexOf(document.activeElement);
  let next;
  if (key === 'Home') next = 0;
  else if (key === 'End') next = n - 1;
  else if (current < 0) next = key === 'ArrowLeft' || key === 'ArrowUp' ? n - 1 : 0;
  else {
    // Buttons on the first row share its top edge; that count is the column count.
    const top = buttons[0].offsetTop;
    const cols = Math.max(1, buttons.filter((b) => b.offsetTop === top).length);
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[key];
    next = (((current + step) % n) + n) % n;
  }
  buttons[next].focus();
  return true;
}

// A key event's time on the performance.now() clock; falls back to now if the browser's
// timeStamp uses another origin.
function eventTime(event) {
  const now = performance.now();
  const t = event.timeStamp;
  return Number.isFinite(t) && t > 0 && t <= now && now - t < 1000 ? t : now;
}

/**
 * Runs one game (a scored run or practice) on gameMachine. Time only reaches the reducer
 * through actions: one setTimeout aimed at nextWakeAt(state), a tick when the tab becomes
 * visible again, and the time of each answer.
 *
 * @param {{ levels: object[], runSeed: number, mode: 'scored' | 'practice',
 *   practiceLevelIndex?: number, rootRef: { current: HTMLElement | null } }} options
 *   `rootRef` is the game's root element; arrow keys move focus among its option buttons.
 */
export function useMissingPieceGame({ levels, runSeed, mode, practiceLevelIndex = 0, rootRef }) {
  const [state, dispatch] = useReducer(gameReducer, undefined, () =>
    createGame({ levels, runSeed, mode, practiceLevelIndex })
  );
  // The keydown listener reads the latest state from here, so it is attached once.
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const wake = nextWakeAt(state);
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
  }, [state]);

  // Background tabs throttle timers; catch up as soon as the page is visible again.
  useEffect(() => {
    const onVisibility = () => dispatch({ type: 'tick', now: performance.now() });
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const beginLevel = useCallback(
    () => dispatch({ type: 'beginLevel', now: performance.now(), wallNow: Date.now() }),
    []
  );
  const answer = useCallback(
    (choice) => dispatch({ type: 'answer', choice, now: performance.now() }),
    []
  );
  const proceed = useCallback(() => dispatch({ type: 'continue', now: performance.now() }), []);
  const changeLevel = useCallback(
    (levelIndex) => dispatch({ type: 'changeLevel', levelIndex }),
    []
  );
  const quit = useCallback(() => dispatch({ type: 'quit' }), []);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      const s = stateRef.current;
      if (s.phase === 'puzzle') {
        const index = optionIndexForKey(e);
        if (index >= 0) {
          if (index < s.puzzle.options.length) {
            e.preventDefault();
            if (!e.repeat) dispatch({ type: 'answer', choice: index, now: eventTime(e) });
          }
        } else if (NAV_KEYS.has(e.key) && moveOptionFocus(rootRef.current, e.key)) {
          e.preventDefault();
        }
        return;
      }
      if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat || isActivatable(e.target)) return;
      const now = performance.now();
      if (s.phase === 'levelIntro') {
        e.preventDefault();
        dispatch({ type: 'beginLevel', now, wallNow: Date.now() });
      } else if (s.phase === 'feedback' || s.phase === 'levelDone') {
        e.preventDefault();
        dispatch({ type: 'continue', now });
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rootRef]);

  return useMemo(
    () => ({ state, beginLevel, answer, proceed, changeLevel, quit }),
    [state, beginLevel, answer, proceed, changeLevel, quit]
  );
}
