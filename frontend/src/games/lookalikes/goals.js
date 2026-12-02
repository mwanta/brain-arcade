/**
 * Secondary goals for Lookalikes: small, calm targets beside the level score. Pure helpers plus a
 * tiny per-browser store (localStorage, always wrapped in try/catch and optional).
 *
 *   closest lookalikes       the closest lure bin the player has caught (bin 1 is closest)
 *   next goal                one gentle thing to beat next time, e.g. "Beat your Level 6 slips"
 */

/** Plain words for each lure bin, from the farthest (5) to the closest (1). */
export const BIN_WORDS = {
  5: 'Three parts',
  4: 'Two parts',
  3: 'One big part',
  2: 'One small part',
  1: 'One tiny tweak',
};

const STORE_KEY = 'la-goals-v1';

/** The closest bin (lowest number) with at least one lookalike caught, or null. */
export function closestCaught(lureByBin) {
  const bins = (lureByBin ?? []).filter((b) => b.caught > 0).map((b) => b.bin);
  return bins.length ? Math.min(...bins) : null;
}

/**
 * One gentle goal from a run's log: the level with the most slips ("Beat your Level 6 slips"),
 * else a nudge toward closer lookalikes. Returns { level, slips, text } (level null when none).
 */
export function nextGoal(log, closestBin = null) {
  let worst = null;
  for (const e of log ?? []) {
    if (!worst || e.slips >= worst.slips) worst = e;
  }
  if (worst && worst.slips > 0) {
    const aim = worst.slips - 1;
    return {
      level: worst.levelNumber,
      slips: worst.slips,
      text: `Beat your Level ${worst.levelNumber} slips: you had ${worst.slips}, aim for ${aim}.`,
    };
  }
  if (worst) {
    const text =
      closestBin !== null && closestBin > 1
        ? `Catch a lookalike closer than "${BIN_WORDS[closestBin].toLowerCase()}".`
        : 'Keep it up: another run as clean as this one.';
    return { level: null, slips: 0, text };
  }
  return { level: null, slips: 0, text: 'Your first run sets your goals.' };
}

function read() {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    const all = raw ? JSON.parse(raw) : {};
    return all && typeof all === 'object' ? all : {};
  } catch {
    return {};
  }
}

/** What this browser remembers for a player: { closestBin, goal } (nulls when nothing yet). */
export function readGoals(profile) {
  const mine = read()[String(profile ?? 'me')] ?? {};
  return {
    closestBin: Number.isFinite(mine.closestBin) ? mine.closestBin : null,
    goal: typeof mine.goal === 'string' ? mine.goal : null,
  };
}

/** Remember a finished run. Returns { previous, closestBin, improvedClosest }. */
export function recordRun(profile, { closestBin, goalText }) {
  const previous = readGoals(profile);
  const best =
    closestBin === null
      ? previous.closestBin
      : previous.closestBin === null
        ? closestBin
        : Math.min(previous.closestBin, closestBin);
  try {
    const all = read();
    all[String(profile ?? 'me')] = { closestBin: best, goal: goalText };
    window.localStorage.setItem(STORE_KEY, JSON.stringify(all));
  } catch {
    // Private mode or blocked storage: the goals just are not remembered.
  }
  return {
    previous,
    closestBin: best,
    improvedClosest:
      closestBin !== null && (previous.closestBin === null || closestBin < previous.closestBin),
  };
}
