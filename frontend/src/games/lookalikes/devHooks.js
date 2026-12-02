import { hookSnapshot } from './gameMachine.js';

// Test hooks for the Lookalikes harness. Vite replaces import.meta.env at build time, so a
// production build without VITE_LA_TEST_HOOKS=1 sees TEST_HOOKS as false and drops everything
// behind it, the global's name included.
export const TEST_HOOKS = import.meta.env.DEV || import.meta.env.VITE_LA_TEST_HOOKS === '1';

let latest = null; // { state, extra } of the game on screen, or null

/**
 * Points window.__LOOKALIKES__.getState() at a game's latest state. Does nothing unless
 * TEST_HOOKS is on. Pass null when the game leaves the screen; getState() then returns null.
 *
 * @param {object | null} state A gameMachine state.
 * @param {{ playId?: number | null, sessionId?: number | null, runSeed?: number | null }} [extra]
 */
export function publishState(state, extra = {}) {
  if (!TEST_HOOKS) return;
  latest = state ? { state, extra } : null;
  if (!window.__LOOKALIKES__) {
    window.__LOOKALIKES__ = {
      version: 1,
      getState: () => (latest ? hookSnapshot(latest.state, latest.extra) : null),
    };
  }
}
