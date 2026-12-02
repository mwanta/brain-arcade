SELECT attempt_id, trial_number, trial_type, stimulus, ref_trial, similarity,
       response, correct, onset_ms, rt_ms, input
FROM trial
WHERE attempt_id = %(attempt_id)s
ORDER BY trial_number
