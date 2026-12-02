-- One play's lure trials by similarity bin and lag band (lag = trial_number - ref_trial - 1;
-- bands 2-5, 6-10, 11-18, shorter or longer lags in the nearest band). `answered` leaves out
-- timeouts; `lookalike` counts correct answers. Same cells as play_cells.sql.
SELECT la.play_id, t.similarity AS bin,
       CASE WHEN t.trial_number - t.ref_trial - 1 <= 5  THEN '2-5'
            WHEN t.trial_number - t.ref_trial - 1 <= 10 THEN '6-10'
            ELSE '11-18' END             AS lag_band,
       COUNT(*)                          AS lures,
       SUM(t.response IS NOT NULL)       AS answered,
       SUM(t.response <=> 'lookalike')   AS lookalike
FROM trial t
JOIN level_attempt la ON la.attempt_id = t.attempt_id
WHERE la.play_id = %(play_id)s AND t.trial_type = 'lure'
GROUP BY la.play_id, bin, lag_band
ORDER BY bin, lag_band
