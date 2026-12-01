import { request } from './client.js';

const trialsPath = (playId, attemptId) => `/game-plays/${playId}/attempts/${attemptId}/trials`;

// trials: one whole level's rows, [{ trial_number, trial_type, stimulus, ref_trial, similarity,
// response, correct, onset_ms, rt_ms, input }]. 201 when stored, 200 for an identical resend.
export const recordTrials = (playId, attemptId, trials) =>
  request(trialsPath(playId, attemptId), { method: 'POST', body: { trials } });
export const listTrials = (playId, attemptId) => request(trialsPath(playId, attemptId));
// Play and per-level REC/LDI, by lure bin and lag band.
export const getRecognition = (playId) => request(`/game-plays/${playId}/recognition`);
