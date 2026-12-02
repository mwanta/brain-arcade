-- Every finished play of one game (all players), oldest first per player, with the
-- player's age at the play, the play's number among that player's finished plays of
-- the game (1 = first) and its counts and rates from recognition_play_score (zero
-- counts and NULL rates for a play without trials). The handler sets the requesting
-- player's plays aside and builds the norm from everyone else's.
SELECT fp.play_id, fp.player_id, fp.session_id, fp.started_at,
       TIMESTAMPDIFF(YEAR, p.birthday, fp.started_at) AS age,
       ROW_NUMBER() OVER (PARTITION BY fp.player_id ORDER BY fp.started_at, fp.play_id) AS play_number,
       COALESCE(r.n_new, 0)                  AS n_new,
       COALESCE(r.n_new_eligible, 0)         AS n_new_eligible,
       COALESCE(r.new_seen, 0)               AS new_seen,
       COALESCE(r.new_lookalike, 0)          AS new_lookalike,
       COALESCE(r.new_eligible_seen, 0)      AS new_eligible_seen,
       COALESCE(r.new_eligible_lookalike, 0) AS new_eligible_lookalike,
       COALESCE(r.n_repeat, 0)               AS n_repeat,
       COALESCE(r.repeat_seen, 0)            AS repeat_seen,
       COALESCE(r.repeat_lookalike, 0)       AS repeat_lookalike,
       COALESCE(r.n_lure, 0)                 AS n_lure,
       COALESCE(r.lure_lookalike, 0)         AS lure_lookalike,
       COALESCE(r.timeouts, 0)               AS timeouts,
       r.rec, r.ldi, r.rec_all, r.ldi_all, r.bias
FROM finished_play fp
JOIN player p ON p.player_id = fp.player_id
LEFT JOIN recognition_play_score r ON r.play_id = fp.play_id
WHERE fp.game_id = %(game_id)s
ORDER BY fp.player_id, fp.started_at, fp.play_id
