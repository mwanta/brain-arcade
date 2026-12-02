/**
 * The Lookalikes API object for createPlayRecorder (games/drift/playRecorder.js). Its
 * recordLevelAttempt saves one level's attempt idempotently: the recorder can call it again after
 * any failure (even one where the POST committed but its response was lost) and the attempt is
 * stored once.
 *
 * client = { startSession, startGamePlay, listLevelAttempts, recordLevelAttempt, finishGamePlay,
 *   endSession }
 * payload for recordLevelAttempt = the attempt body (see attemptPayload in scoring.js)
 */

function sameAttempt(saved, attempt) {
  const stamp = (s) => String(s ?? '').replace(/Z$/, '');
  return (
    saved.level_id === attempt.level_id &&
    stamp(saved.started_at) === stamp(attempt.started_at) &&
    saved.passed === attempt.passed &&
    saved.duration_ms === attempt.duration_ms &&
    saved.error_count === attempt.error_count
  );
}

export function makeLookalikesApi(client) {
  // The attempt as it is stored, or undefined.
  async function findAttempt(playId, attempt) {
    const saved = await client.listLevelAttempts(playId);
    return (saved ?? []).find((s) => sameAttempt(s, attempt));
  }

  return {
    startSession: (...args) => client.startSession(...args),
    startGamePlay: (...args) => client.startGamePlay(...args),
    finishGamePlay: (...args) => client.finishGamePlay(...args),
    endSession: (...args) => client.endSession(...args),

    // A POST can commit although its response is lost: read back before and after a failed POST.
    async recordLevelAttempt(playId, attempt) {
      const existing = await findAttempt(playId, attempt);
      if (existing) return existing;
      try {
        return await client.recordLevelAttempt(playId, attempt);
      } catch (error) {
        const recovered = await findAttempt(playId, attempt);
        if (recovered) return recovered;
        throw error;
      }
    },
  };
}
