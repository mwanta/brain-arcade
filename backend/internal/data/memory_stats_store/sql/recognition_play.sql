-- A play's recognition counts and rates (no row if the play has no trials).
SELECT n_new, n_new_eligible, new_seen, new_lookalike, new_eligible_seen, new_eligible_lookalike,
       n_repeat, repeat_seen, repeat_lookalike, n_lure, lure_lookalike, timeouts,
       rec, ldi, rec_all, ldi_all, bias
FROM recognition_play_score
WHERE play_id = %(play_id)s
