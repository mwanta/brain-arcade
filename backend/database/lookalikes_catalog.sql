-- Add Lookalikes to an existing database: the game's catalog rows (memory
-- domain, game, setting types, levels, level settings) in the existing tables.
-- Run with the MySQL client against brain_arcade. Safe to run more than once.
-- IDs are resolved by name and level number, so they can differ from seed.sql.
-- It inserts the memory domain and the three shared setting types only when
-- they are missing and never updates shared rows; Lookalikes' own rows are
-- updated to match.
-- The level table below must stay identical to the one in seed.sql (CI diffs them).
USE brain_arcade;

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
    ('trial_count', 'trials', 'Number of comparisons (rounds) per level in Quick Match, Signal Lights and Flexibility.')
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
