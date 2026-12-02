// Flexibility saves exactly like Quick Match: one session, one game play, one level attempt
// per level, with retry-safe reads. The lifecycle is not game specific, so reuse it.
export { QuickMatchRun as FlexibilityRun } from '../quick-match/gameRun.js';
