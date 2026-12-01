-- Recognition counts and rates for each level attempt of a play that has trials,
-- in the order the attempts were played.
SELECT r.attempt_id, r.level_id, l.level_number, r.lag_min,
       r.n_new, r.n_new_eligible, r.new_seen, r.new_lookalike, r.new_eligible_seen, r.new_eligible_lookalike,
       r.n_repeat, r.repeat_seen, r.repeat_lookalike, r.n_lure, r.lure_lookalike, r.timeouts,
       r.rec, r.ldi, r.rec_all, r.ldi_all, r.bias
FROM recognition_attempt_score r
JOIN level_attempt la ON la.attempt_id = r.attempt_id
JOIN level l          ON l.level_id = r.level_id
WHERE r.play_id = %(play_id)s
ORDER BY la.started_at, la.attempt_id
