// Test hooks for the Missing Piece harness. Vite replaces import.meta.env at build time, so a
// production build sees TEST_HOOKS as false and drops everything behind it.
export const TEST_HOOKS = import.meta.env.DEV || import.meta.env.VITE_MP_TEST_HOOKS === '1';

/**
 * Mirrors the game state onto window.__MISSING_PIECE__ for the harness. Does nothing unless
 * TEST_HOOKS is on. Pass null to clear it.
 *
 * @param {object | null} state A gameMachine state, or a tutorial stand-in with the same fields.
 * @param {{ seed?: number, sessionId?: number | null, playId?: number | null }} [extra]
 */
export function publishState(state, extra = {}) {
  if (!TEST_HOOKS) return;
  if (!state) {
    window.__MISSING_PIECE__ = null;
    return;
  }
  const puzzle = state.puzzle ?? null;
  window.__MISSING_PIECE__ = {
    version: 1,
    mode: state.mode,
    phase: state.phase,
    levelNumber: state.level?.levelNumber ?? null,
    puzzleIndex: state.puzzleIndex ?? null,
    puzzlesInLevel: state.puzzles?.length || state.level?.trialCount || null,
    optionCount: puzzle ? puzzle.options.length : (state.level?.optionCount ?? null),
    correctIndex: puzzle ? puzzle.answerIndex : null,
    seed: extra.seed ?? null,
    puzzleId: puzzle?.id ?? null,
    sessionId: extra.sessionId ?? null,
    playId: extra.playId ?? null,
  };
}
