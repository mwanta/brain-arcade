-- Lure trials of every finished play of one game, by similarity bin and lag band
-- (lag = trial_number - ref_trial - 1; bands 2-5, 6-10, 11-18, shorter or longer lags in
-- the nearest band). `answered` leaves out timeouts; `lookalike` counts correct answers.
SELECT la.play_id, t.similarity AS bin,
       CASE WHEN t.trial_number - t.ref_trial - 1 <= 5  THEN '2-5'
            WHEN t.trial_number - t.ref_trial - 1 <= 10 THEN '6-10'
            ELSE '11-18' END             AS lag_band,
       COUNT(*)                          AS lures,
       SUM(t.response IS NOT NULL)       AS answered,
       SUM(t.response <=> 'lookalike')   AS lookalike
FROM trial t
JOIN level_attempt la ON la.attempt_id = t.attempt_id
JOIN game_play gp     ON gp.play_id = la.play_id
WHERE gp.game_id = %(game_id)s AND gp.finished_at IS NOT NULL AND t.trial_type = 'lure'
GROUP BY la.play_id, bin, lag_band
ORDER BY la.play_id, bin, lag_band
