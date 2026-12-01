import { request } from './client.js';

// The Lookalikes memory-age reading: estimate, range, gap, status, change, trend, history, norm
// summary and note. HTTP 200 for every status (no_plays, insufficient_data, ...).
export const getMemoryAge = (playerId, gameId) =>
  request(
    `/players/${playerId}/stats/memory-age?${new URLSearchParams({ game_id: String(gameId) })}`
  );
