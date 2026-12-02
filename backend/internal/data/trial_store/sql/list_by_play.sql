-- Every trial of a play: attempts in the order they were played, then trial_number.
SELECT t.attempt_id, t.trial_number, t.trial_type, t.stimulus, t.ref_trial, t.similarity,
       t.response, t.correct, t.onset_ms, t.rt_ms, t.input
FROM trial t
JOIN level_attempt la ON la.attempt_id = t.attempt_id
WHERE la.play_id = %(play_id)s
ORDER BY la.started_at, la.attempt_id, t.trial_number
