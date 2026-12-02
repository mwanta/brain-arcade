-- Add Lookalikes to an existing database: the trial table, the recognition views, and
-- the game's catalog rows (memory domain, game, setting types, levels, level settings).
-- Run with the MySQL client against brain_arcade. Safe to run more than once.
--   Part A is the "Lookalikes schema" block of schema.sql, copied byte-identical (CI
--          diffs them). It only creates or replaces objects, and never touches rows.
--   Part B is catalog data using the existing tables. IDs are resolved by name and
--          level number, so they can differ from seed.sql. It inserts the memory
--          domain and the three shared setting types only when they are missing and
--          never updates shared rows; Lookalikes' own rows are updated to match.
-- The level table below must stay identical to the one in seed.sql.
USE brain_arcade;

-- ---- Part A: schema ---------------------------------------------------------

-- BEGIN Lookalikes schema
-- One row per creature shown in a level attempt, numbered 1..N in the order
-- shown. Lag (trial_number - ref_trial - 1) and eligibility (a new trial after
-- the level's opening: trial_number > the level's lag_min setting) are derived,
-- not stored. Times are ms offsets from the level start, so they don't depend
-- on the server's time zone. Allowed values live in models/trial.py.
CREATE TABLE IF NOT EXISTS trial (
    attempt_id   INT         NOT NULL,
    trial_number SMALLINT    NOT NULL,   -- 1..N in the order shown
    trial_type   VARCHAR(20) NOT NULL,   -- Lookalikes: new, repeat, lure
    stimulus     VARCHAR(50) NOT NULL,   -- creature code
    ref_trial    SMALLINT    NULL,       -- earlier trial this one repeats or resembles
    similarity   TINYINT     NULL,       -- lure bin, 1 closest .. 5
    response     VARCHAR(20) NULL,       -- new, seen, lookalike; NULL = timeout
    correct      BOOL        NOT NULL,
    onset_ms     INT         NOT NULL,   -- ms after the level start
    rt_ms        INT         NULL,
    input        VARCHAR(10) NULL,       -- key, click, tap
    PRIMARY KEY (attempt_id, trial_number),
    CONSTRAINT fk_trial_attempt FOREIGN KEY (attempt_id) REFERENCES level_attempt (attempt_id) ON DELETE CASCADE,
    CONSTRAINT chk_trial_number     CHECK (trial_number >= 1),
    CONSTRAINT chk_trial_ref        CHECK (ref_trial IS NULL OR (ref_trial >= 1 AND ref_trial < trial_number)),
    CONSTRAINT chk_trial_similarity CHECK (similarity IS NULL OR similarity BETWEEN 1 AND 5),
    CONSTRAINT chk_trial_times      CHECK (onset_ms >= 0 AND (rt_ms IS NULL OR rt_ms >= 0)),
    CONSTRAINT chk_trial_answered   CHECK ((response IS NULL) = (rt_ms IS NULL))
);

-- hits/n - fa/n_fa, or NULL when either n is 0: the difference of two rates.
DROP FUNCTION IF EXISTS rate_difference;
DELIMITER //
CREATE FUNCTION rate_difference(hits DOUBLE, n DOUBLE, fa DOUBLE, n_fa DOUBLE)
RETURNS DOUBLE
DETERMINISTIC NO SQL
RETURN IF(n = 0 OR n_fa = 0, NULL, hits / n - fa / n_fa)//
DELIMITER ;

-- Recognition scores for each level attempt that has trials. The n_* counts
-- are answered trials only; timeouts (response NULL, any type) are counted in
-- `timeouts` and left out of every rate. Eligible new trials come after the
-- level's opening: trial_number > lag_min (0 if the level has no lag_min).
--   rec     = p(seen | repeat)      - p(seen | eligible new)
--   ldi     = p(lookalike | lure)   - p(lookalike | eligible new)
--   rec_all, ldi_all: the same over every new trial
--   bias    = p(lookalike | repeat) - p(lookalike | new)
CREATE OR REPLACE VIEW recognition_attempt_score AS
SELECT c.attempt_id, c.play_id, c.level_id, c.lag_min,
       c.n_new, c.n_new_eligible, c.new_seen, c.new_lookalike,
       c.new_eligible_seen, c.new_eligible_lookalike,
       c.n_repeat, c.repeat_seen, c.repeat_lookalike,
       c.n_lure, c.lure_lookalike, c.timeouts,
       rate_difference(c.repeat_seen, c.n_repeat, c.new_eligible_seen, c.n_new_eligible)       AS rec,
       rate_difference(c.lure_lookalike, c.n_lure, c.new_eligible_lookalike, c.n_new_eligible) AS ldi,
       rate_difference(c.repeat_seen, c.n_repeat, c.new_seen, c.n_new)                         AS rec_all,
       rate_difference(c.lure_lookalike, c.n_lure, c.new_lookalike, c.n_new)                   AS ldi_all,
       rate_difference(c.repeat_lookalike, c.n_repeat, c.new_lookalike, c.n_new)               AS bias
FROM (
    SELECT la.attempt_id, la.play_id, la.level_id,
           COALESCE(lm.lag_min, 0) AS lag_min,
           SUM(t.trial_type = 'new' AND t.response IS NOT NULL)                 AS n_new,
           SUM(t.trial_type = 'new' AND t.response IS NOT NULL
               AND t.trial_number > COALESCE(lm.lag_min, 0))                    AS n_new_eligible,
           SUM(t.trial_type = 'new' AND t.response <=> 'seen')                  AS new_seen,
           SUM(t.trial_type = 'new' AND t.response <=> 'lookalike')             AS new_lookalike,
           SUM(t.trial_type = 'new' AND t.response <=> 'seen'
               AND t.trial_number > COALESCE(lm.lag_min, 0))                    AS new_eligible_seen,
           SUM(t.trial_type = 'new' AND t.response <=> 'lookalike'
               AND t.trial_number > COALESCE(lm.lag_min, 0))                    AS new_eligible_lookalike,
           SUM(t.trial_type = 'repeat' AND t.response IS NOT NULL)              AS n_repeat,
           SUM(t.trial_type = 'repeat' AND t.response <=> 'seen')               AS repeat_seen,
           SUM(t.trial_type = 'repeat' AND t.response <=> 'lookalike')          AS repeat_lookalike,
           SUM(t.trial_type = 'lure' AND t.response IS NOT NULL)                AS n_lure,
           SUM(t.trial_type = 'lure' AND t.response <=> 'lookalike')            AS lure_lookalike,
           SUM(t.response IS NULL)                                              AS timeouts
    FROM level_attempt la
    JOIN trial t ON t.attempt_id = la.attempt_id
    LEFT JOIN (SELECT ls.level_id, ls.setting_value AS lag_min
               FROM level_setting ls
               JOIN setting_type st ON st.setting_type_id = ls.setting_type_id
               WHERE st.name = 'lag_min') lm ON lm.level_id = la.level_id
    GROUP BY la.attempt_id, la.play_id, la.level_id, lm.lag_min
) c;

-- The same counts summed over each play's attempts, with the rates recomputed
-- from the sums (never averaged across levels).
CREATE OR REPLACE VIEW recognition_play_score AS
SELECT c.play_id,
       c.n_new, c.n_new_eligible, c.new_seen, c.new_lookalike,
       c.new_eligible_seen, c.new_eligible_lookalike,
       c.n_repeat, c.repeat_seen, c.repeat_lookalike,
       c.n_lure, c.lure_lookalike, c.timeouts,
       rate_difference(c.repeat_seen, c.n_repeat, c.new_eligible_seen, c.n_new_eligible)       AS rec,
       rate_difference(c.lure_lookalike, c.n_lure, c.new_eligible_lookalike, c.n_new_eligible) AS ldi,
       rate_difference(c.repeat_seen, c.n_repeat, c.new_seen, c.n_new)                         AS rec_all,
       rate_difference(c.lure_lookalike, c.n_lure, c.new_lookalike, c.n_new)                   AS ldi_all,
       rate_difference(c.repeat_lookalike, c.n_repeat, c.new_lookalike, c.n_new)               AS bias
FROM (
    SELECT play_id,
           SUM(n_new) AS n_new, SUM(n_new_eligible) AS n_new_eligible,
           SUM(new_seen) AS new_seen, SUM(new_lookalike) AS new_lookalike,
           SUM(new_eligible_seen) AS new_eligible_seen,
           SUM(new_eligible_lookalike) AS new_eligible_lookalike,
           SUM(n_repeat) AS n_repeat, SUM(repeat_seen) AS repeat_seen,
           SUM(repeat_lookalike) AS repeat_lookalike,
           SUM(n_lure) AS n_lure, SUM(lure_lookalike) AS lure_lookalike,
           SUM(timeouts) AS timeouts
    FROM recognition_attempt_score
    GROUP BY play_id
) c;
-- END Lookalikes schema

-- ---- Part B: catalog --------------------------------------------------------

START TRANSACTION;

INSERT INTO cognitive_domain (name, description)
VALUES ('memory', 'Holding and recalling information over short periods.')
ON DUPLICATE KEY UPDATE name = name;

INSERT INTO game (domain_id, name, instructions)
SELECT d.domain_id, 'Lookalikes', 'Creatures appear one at a time. Press New if you haven''t seen it, Seen if it''s an exact repeat, or Lookalike if it''s a near-twin of one you saw earlier. Each level allows a few slips, shown before it starts.'
FROM cognitive_domain d
WHERE d.name = 'memory'
ON DUPLICATE KEY UPDATE domain_id = VALUES(domain_id), instructions = VALUES(instructions);

-- Shared setting types: added only if missing (older databases may lack trial_count),
-- never changed.
INSERT INTO setting_type (name, unit, description) VALUES
    ('time_limit',  'ms',     'Time allowed to answer (per round in Drift); slower counts as a fail.'),
    ('max_errors',  'errors', 'Most errors allowed while still passing the level (not used by Drift, which gives lives instead).'),
    ('trial_count', 'trials', 'Number of comparisons (rounds) per level in Quick Match and Signal Lights.')
ON DUPLICATE KEY UPDATE name = name;

-- Lookalikes' own setting types.
INSERT INTO setting_type (name, unit, description) VALUES
    ('repeat_count',     'trials',   'Lookalikes: creatures shown again exactly (the right answer is Seen).'),
    ('lure_count',       'trials',   'Lookalikes: near-twins of an earlier creature (the right answer is Lookalike).'),
    ('lag_min',          'trials',   'Lookalikes: fewest creatures between a creature and its repeat or lookalike; also the length of the all-new opening.'),
    ('lag_max',          'trials',   'Lookalikes: most creatures between a creature and its repeat or lookalike.'),
    ('lure_bin_min',     'bin',      'Lookalikes: the closest lookalike band used, from 1 (nearly identical) to 5 (clearly different).'),
    ('lure_bin_max',     'bin',      'Lookalikes: the easiest lookalike band used, from 1 (nearly identical) to 5 (clearly different).'),
    ('close_lure_count', 'trials',   'Lookalikes: how many of a level''s lookalikes use the closest band; the rest use the easiest band.'),
    ('family_count',     'families', 'Lookalikes: kinds of creature (families) used in a level; fewer families make creatures more alike.')
ON DUPLICATE KEY UPDATE unit = VALUES(unit), description = VALUES(description);

INSERT INTO level (game_id, level_number)
SELECT g.game_id, c.level_number
FROM game g
CROSS JOIN (
    SELECT 1 AS level_number UNION ALL SELECT 2 UNION ALL SELECT 3
    UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6
    UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9 UNION ALL SELECT 10
) c
WHERE g.name = 'Lookalikes'
ON DUPLICATE KEY UPDATE level_number = VALUES(level_number);

-- time_limit is the answer window per creature in ms; trial_count is creatures per level.
INSERT INTO level_setting (level_id, setting_type_id, setting_value)
SELECT l.level_id, st.setting_type_id,
       CASE st.name
           WHEN 'time_limit'       THEN c.time_limit
           WHEN 'max_errors'       THEN c.max_errors
           WHEN 'trial_count'      THEN c.trial_count
           WHEN 'repeat_count'     THEN c.repeat_count
           WHEN 'lure_count'       THEN c.lure_count
           WHEN 'lag_min'          THEN c.lag_min
           WHEN 'lag_max'          THEN c.lag_max
           WHEN 'lure_bin_min'     THEN c.lure_bin_min
           WHEN 'lure_bin_max'     THEN c.lure_bin_max
           WHEN 'close_lure_count' THEN c.close_lure_count
           WHEN 'family_count'     THEN c.family_count
       END
FROM (
-- BEGIN Lookalikes level table (keep identical in seed.sql and lookalikes_catalog.sql)
SELECT * FROM (VALUES
    ROW( 1, 20, 4, 4, 2,  5, 5, 5, 4, 6, 4000, 3),
    ROW( 2, 20, 4, 4, 2,  6, 4, 5, 2, 6, 4000, 3),
    ROW( 3, 22, 4, 5, 3,  8, 4, 4, 5, 5, 3500, 3),
    ROW( 4, 22, 4, 5, 3,  9, 3, 4, 2, 5, 3500, 3),
    ROW( 5, 24, 5, 5, 4, 10, 3, 3, 5, 4, 3500, 3),
    ROW( 6, 24, 5, 5, 4, 12, 2, 3, 3, 4, 3500, 3),
    ROW( 7, 26, 5, 6, 5, 13, 2, 2, 6, 3, 3500, 3),
    ROW( 8, 26, 5, 6, 6, 15, 1, 2, 3, 3, 3500, 3),
    ROW( 9, 28, 6, 6, 6, 16, 1, 2, 4, 2, 3500, 3),
    ROW(10, 28, 6, 6, 7, 18, 1, 1, 6, 2, 3500, 3)
) AS t (level_number, trial_count, repeat_count, lure_count, lag_min, lag_max,
        lure_bin_min, lure_bin_max, close_lure_count, family_count, time_limit, max_errors)
-- END Lookalikes level table
) c
JOIN game g ON g.name = 'Lookalikes'
JOIN level l ON l.game_id = g.game_id AND l.level_number = c.level_number
JOIN setting_type st
  ON st.name IN ('time_limit', 'max_errors', 'trial_count', 'repeat_count', 'lure_count', 'lag_min', 'lag_max',
                 'lure_bin_min', 'lure_bin_max', 'close_lure_count', 'family_count')
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);

COMMIT;
