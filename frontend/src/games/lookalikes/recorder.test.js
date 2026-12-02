import { createPlayRecorder } from '../drift/playRecorder.js';
import { makeLookalikesApi } from './recorder.js';

// A fake backend that remembers what was stored, with switches to fail chosen calls.
function makeBackend() {
  const state = {
    attempts: [],
    trials: new Map(),
    posts: 0,
    trialPosts: 0,
    finished: 0,
    ended: 0,
    failNext: {},
    loseResponse: false,
  };
  const maybeFail = (name) => {
    if (state.failNext[name] > 0) {
      state.failNext[name] -= 1;
      throw new Error(`${name} failed`);
    }
  };
  const client = {
    async startSession() {
      return { session_id: 7 };
    },
    async startGamePlay() {
      return { play_id: 70 };
    },
    async listLevelAttempts() {
      maybeFail('list');
      return state.attempts.map((a) => ({ ...a }));
    },
    async recordLevelAttempt(_play, body) {
      maybeFail('attempt');
      state.posts += 1;
      const saved = { ...body, attempt_id: 1000 + state.attempts.length };
      state.attempts.push(saved);
      if (state.loseResponse) {
        state.loseResponse = false;
        throw new Error('response lost');
      }
      return saved;
    },
    async recordTrials(_play, attemptId, trials) {
      maybeFail('trials');
      state.trialPosts += 1;
      state.trials.set(attemptId, trials);
      return trials;
    },
    async finishGamePlay() {
      state.finished += 1;
      return {};
    },
    async endSession() {
      state.ended += 1;
    },
  };
  return { state, client };
}

const attempt = (n) => ({
  level_id: 500 + n,
  passed: true,
  duration_ms: 1000 * n,
  error_count: 0,
  started_at: `2026-12-01T10:0${n}:00.123Z`,
});
const trials = (n) => [{ trial_number: 1, trial_type: 'new', level: n }];

describe('makeLookalikesApi', () => {
  test('saves the attempt, then its trials; passes the other calls through', async () => {
    const { state, client } = makeBackend();
    const api = makeLookalikesApi(client);
    expect((await api.startSession(1)).session_id).toBe(7);
    expect((await api.startGamePlay(7, 50)).play_id).toBe(70);
    const saved = await api.recordLevelAttempt(70, { attempt: attempt(1), trials: trials(1) });
    expect(saved.attempt_id).toBe(1000);
    expect(state.posts).toBe(1);
    expect(state.trials.get(1000)).toEqual(trials(1));
  });

  test('is idempotent: calling twice never duplicates the attempt (trials resend is safe)', async () => {
    const { state, client } = makeBackend();
    const api = makeLookalikesApi(client);
    await api.recordLevelAttempt(70, { attempt: attempt(1), trials: trials(1) });
    await api.recordLevelAttempt(70, { attempt: attempt(1), trials: trials(1) });
    expect(state.attempts).toHaveLength(1);
    expect(state.posts).toBe(1);
    expect(state.trialPosts).toBe(2);
  });

  test('a lost POST response is recovered by reading the attempt back', async () => {
    const { state, client } = makeBackend();
    state.loseResponse = true;
    const api = makeLookalikesApi(client);
    const saved = await api.recordLevelAttempt(70, { attempt: attempt(2), trials: trials(2) });
    expect(saved.attempt_id).toBe(1000);
    expect(state.attempts).toHaveLength(1);
    expect(state.trials.get(1000)).toEqual(trials(2));
  });

  test('a failed trials POST leaves the attempt stored; the retry only sends the trials', async () => {
    const { state, client } = makeBackend();
    state.failNext.trials = 1;
    const api = makeLookalikesApi(client);
    await expect(
      api.recordLevelAttempt(70, { attempt: attempt(3), trials: trials(3) })
    ).rejects.toThrow('trials failed');
    expect(state.attempts).toHaveLength(1);
    await api.recordLevelAttempt(70, { attempt: attempt(3), trials: trials(3) });
    expect(state.attempts).toHaveLength(1);
    expect(state.posts).toBe(1);
    expect(state.trials.get(1000)).toEqual(trials(3));
  });

  test('a started_at with or without the trailing Z counts as the same attempt', async () => {
    const { state, client } = makeBackend();
    const api = makeLookalikesApi(client);
    await api.recordLevelAttempt(70, { attempt: attempt(1), trials: trials(1) });
    state.attempts[0].started_at = state.attempts[0].started_at.replace(/Z$/, '');
    await api.recordLevelAttempt(70, { attempt: attempt(1), trials: trials(1) });
    expect(state.attempts).toHaveLength(1);
  });

  test('a failed POST with nothing stored surfaces the error', async () => {
    const { client, state } = makeBackend();
    state.failNext.attempt = 1;
    const api = makeLookalikesApi(client);
    await expect(
      api.recordLevelAttempt(70, { attempt: attempt(1), trials: trials(1) })
    ).rejects.toThrow('attempt failed');
  });
});

describe('with createPlayRecorder', () => {
  test('retry after a mid-save failure resumes: every level saved once, play finished once', async () => {
    const { state, client } = makeBackend();
    const rec = createPlayRecorder(makeLookalikesApi(client), { playerId: 1, gameId: 50 });
    await rec.begin();
    state.failNext.trials = 1;
    rec.record({ attempt: attempt(1), trials: trials(1) });
    rec.record({ attempt: attempt(2), trials: trials(2) });
    await rec.finish();
    expect(rec.status).toBe('error');
    expect(state.finished).toBe(0);
    await rec.retry();
    expect(rec.status).toBe('saved');
    expect(state.attempts.map((a) => a.level_id)).toEqual([501, 502]);
    expect(state.trials.size).toBe(2);
    expect(state.finished).toBe(1);
    expect(state.ended).toBe(1);
  });

  test('a failure while listing attempts is also retried cleanly', async () => {
    const { state, client } = makeBackend();
    const rec = createPlayRecorder(makeLookalikesApi(client), { playerId: 1, gameId: 50 });
    await rec.begin();
    state.failNext.list = 1;
    rec.record({ attempt: attempt(1), trials: trials(1) });
    await rec.finish();
    expect(rec.status).toBe('error');
    await rec.retry();
    expect(rec.status).toBe('saved');
    expect(state.attempts).toHaveLength(1);
  });
});
