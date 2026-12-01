INSERT INTO trial (attempt_id, trial_number, trial_type, stimulus, ref_trial, similarity,
                   response, correct, onset_ms, rt_ms, input)
VALUES (%(attempt_id)s, %(trial_number)s, %(trial_type)s, %(stimulus)s, %(ref_trial)s, %(similarity)s,
        %(response)s, %(correct)s, %(onset_ms)s, %(rt_ms)s, %(input)s)
