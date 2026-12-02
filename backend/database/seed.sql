USE brain_arcade;

-- ---- players ----------------------------------------------------------------
INSERT INTO player (username, birthday, gender, occupation, education_level) VALUES
    ('ada_lovelace',  '1995-12-10', 'female',            'technology', 'master'),
    ('alan_turing',   '1992-06-23', 'male',              'education',  'doctorate'),
    ('grace_hopper',  '1990-12-09', 'female',            'technology', 'doctorate'),
    ('sam_rivera',    '2001-03-15', 'non_binary',        'student',    'some_college'),
    ('casual_player', '2006-05-10', 'prefer_not_to_say', NULL,         NULL);

-- used later to generate realistic demo data for the cohort stats queries, so the cohort has enough players to compare.
INSERT INTO player (player_id, username, birthday, gender, occupation, education_level) VALUES
    (201, 'maya_chen',   '1998-04-17', 'female', 'healthcare', 'bachelor'),
    (202, 'leo_martins', '2005-09-02', 'male',   'student',    'some_college'),
    (203, 'omar_haddad', '1957-02-11', 'male',   'retired',    'master'),
    (204, 'priya_nair',  '1985-07-08', 'female', 'business',   'master');

-- ---- game catalog -----------------------------------------------------------
INSERT INTO cognitive_domain (domain_id, name, description) VALUES
    (1, 'memory',                'Holding and recalling information over short periods.'),
    (2, 'attention',             'Staying focused on relevant items while ignoring distractions.'),
    (3, 'processing_speed',      'How quickly simple tasks are completed accurately.'),
    (4, 'cognitive_flexibility', 'Switching between rules or tasks quickly and accurately.');

INSERT INTO game (game_id, domain_id, name, instructions) VALUES
    (1, 1, 'Matrix',          'Watch the tiles light up, then tap them back in the same order. Each level grows a new pattern one tile per round, up to 6 tiles; later levels flash faster and give less time. A wrong tile or running out of time ends the game.'),
    (3, 3, 'Quick Match',     'Remember th-e first symbol. For each new symbol, press right for Same or left for Different compared with the immediately previous symbol. Complete every comparison within the per-symbol time limit and stay within the error allowance to pass. Wrong answers and timeouts each count as one error.'),
    (4, 4, 'Drift',           'Follow the cars. If a red car is driving, tap the arrow for the way it is moving. If a blue car is drifting, with tire smoke and skid marks, tap the arrow for the way it is facing. Ignore the grey cars, they are only there to distract you.'),
    (5, 4, 'Flexibility',     'A color word appears in colored ink. A label tells you the rule: tap the INK color, or tap the WORD. The rule keeps changing, so read the label every time. Answer every word within the time limit and stay within the error allowance to pass. Wrong answers and timeouts each count as one error.'),
    (6, 2, 'Signal Lights', 'A row of traffic lights appears and one is outlined. Press left if its top lamp is lit, down if its middle lamp is lit or right if its bottom lamp is lit. Ignore the other lights; they often show a different colour. Answer within the time limit and stay within the error allowance to pass. Wrong answers and timeouts each count as one error.');

INSERT INTO setting_type (setting_type_id, name, unit, description) VALUES
    (1,  'sequence_length',     'items',  'Number of items the player must remember.'),
    (2,  'time_limit',          'ms',     'Time allowed to answer (per round in Drift); slower counts as a fail.'),
    (4,  'max_errors',          'errors', 'Most errors allowed while still passing the level (not used by Drift, which gives lives instead).'),
    (5,  'trial_count',         'trials', 'Number of comparisons (rounds) per level in Quick Match, Signal Lights and Flexibility.'),
    (6,  'switch_probability',  'ratio',  'Chance the rule switches from one round to the next (Drift: driving or drifting; Flexibility: INK or WORD).'),
    (7,  'car_count',           'cars',   'Cars to follow on the road at once.'),
    (8,  'move_speed',          'px/s',   'How fast the cars move across the screen.'),
    (9,  'conflict_ratio',      'ratio',  'Share of rounds where the two cues disagree (Drift: facing and movement; Flexibility: ink color and word).'),
    (10, 'distractor_count',    'cars',   'Grey cars that drive straight the opposite way to the cars to follow, as distractions; 0 for none.'),
    (11, 'light_count',         'lights', 'Traffic lights in the Signal Lights row, including the outlined one.'),
    (12, 'decoy_ratio',         'ratio',  'Share of the other Signal Lights showing a different colour from the outlined light.'),
    (13, 'flash_ms',            'ms',     'Matrix: how long each tile stays lit while the pattern is shown.');

INSERT INTO level (level_id, game_id, level_number) VALUES
    (1, 1, 1), (2, 1, 2), (3, 1, 3), (4, 1, 4), (5, 1, 5),
    (6, 1, 6), (47, 1, 7), (48, 1, 8), (49, 1, 9), (50, 1, 10),
    (7, 3, 1), (8, 3, 2),
    (9, 4, 1),  (10, 4, 2), (11, 4, 3), (12, 4, 4), (13, 4, 5),
    (14, 4, 6), (15, 4, 7), (16, 4, 8), (17, 4, 9), (18, 4, 10),
    (19, 3, 3), (20, 3, 4), (21, 3, 5), (22, 3, 6),
    (23, 3, 7), (24, 3, 8), (25, 3, 9), (26, 3, 10),
    (27, 5, 1), (28, 5, 2), (29, 5, 3), (30, 5, 4), (31, 5, 5),
    (32, 5, 6), (33, 5, 7), (34, 5, 8), (35, 5, 9), (36, 5, 10),
    (37, 6, 1), (38, 6, 2), (39, 6, 3), (40, 6, 4), (41, 6, 5),
    (42, 6, 6), (43, 6, 7), (44, 6, 8), (45, 6, 9), (46, 6, 10);

INSERT INTO level_setting (level_id, setting_type_id, setting_value) VALUES
    -- Matrix: every level grows a new pattern one tile per round, up to 6 tiles. Later levels flash each tile
    -- for less time (flash_ms) and give less time to tap each round back (time_limit); no wrong tiles allowed
    (1 , 1, 6), (1 , 2, 12000), (1 , 4, 0), (1 , 13, 700),
    (2 , 1, 6), (2 , 2, 11500), (2 , 4, 0), (2 , 13, 660),
    (3 , 1, 6), (3 , 2, 11000), (3 , 4, 0), (3 , 13, 620),
    (4 , 1, 6), (4 , 2, 10500), (4 , 4, 0), (4 , 13, 580),
    (5 , 1, 6), (5 , 2, 10000), (5 , 4, 0), (5 , 13, 540),
    (6 , 1, 6), (6 , 2,  9500), (6 , 4, 0), (6 , 13, 500),
    (47, 1, 6), (47, 2,  9000), (47, 4, 0), (47, 13, 460),
    (48, 1, 6), (48, 2,  8500), (48, 4, 0), (48, 13, 420),
    (49, 1, 6), (49, 2,  8000), (49, 4, 0), (49, 13, 380),
    (50, 1, 6), (50, 2,  7500), (50, 4, 0), (50, 13, 340),
    -- Quick Match: 12 comparisons per level; time_limit is per comparison (ms).
    -- Keep the original two levels' time and error settings.
    (7, 2, 2000), (7, 4, 2), (7, 5, 12),
    (8, 2, 1200), (8, 4, 1), (8, 5, 12),
    (19, 2, 1100), (19, 4, 1), (19, 5, 12),
    (20, 2, 1000), (20, 4, 1), (20, 5, 12),
    (21, 2,  900), (21, 4, 1), (21, 5, 12),
    (22, 2,  800), (22, 4, 1), (22, 5, 12),
    (23, 2,  700), (23, 4, 1), (23, 5, 12),
    (24, 2,  600), (24, 4, 1), (24, 5, 12),
    (25, 2,  500), (25, 4, 1), (25, 5, 12),
    (26, 2,  400), (26, 4, 1), (26, 5, 12),
    -- Drift, levels 1-5 (no distractors): more cars, faster, more switching and conflict, less time
    -- columns: time_limit (per round), switch_probability, car_count, move_speed, conflict_ratio, distractor_count
    -- Round count and mistakes come from the game, not the database: 5 rounds per level, 5 lives per game.
    (9,  2, 3000), (9,  6, 0.20), (9,  7, 3), (9,  8,  60), (9,  9, 0.30), (9, 10, 0),
    (10, 2, 2800), (10, 6, 0.25), (10, 7, 4), (10, 8,  70), (10, 9, 0.35), (10, 10, 0),
    (11, 2, 2600), (11, 6, 0.30), (11, 7, 6), (11, 8,  80), (11, 9, 0.40), (11, 10, 0),
    (12, 2, 2400), (12, 6, 0.35), (12, 7, 8), (12, 8,  90), (12, 9, 0.45), (12, 10, 0),
    (13, 2, 2200), (13, 6, 0.40), (13, 7, 10), (13, 8, 100), (13, 9, 0.50), (13, 10, 0),
    -- Drift, levels 6-10 (grey distractor cars driving the other way): level 6 starts slow and sparse,
    -- then each level adds speed, cars and distractors
    (14, 2, 2600), (14, 6, 0.40), (14, 7, 3), (14, 8,  50), (14, 9, 0.50), (14, 10, 2),
    (15, 2, 2400), (15, 6, 0.45), (15, 7, 4), (15, 8,  70), (15, 9, 0.55), (15, 10, 3),
    (16, 2, 2200), (16, 6, 0.50), (16, 7, 5), (16, 8,  90), (16, 9, 0.60), (16, 10, 4),
    (17, 2, 2000), (17, 6, 0.55), (17, 7, 6), (17, 8, 110), (17, 9, 0.65), (17, 10, 5),
    (18, 2, 1800), (18, 6, 0.60), (18, 7, 8), (18, 8, 130), (18, 9, 0.70), (18, 10, 6),
    -- Flexibility: 12 words per level; the rule (INK or WORD) flips more often, more words
    -- have ink and meaning that disagree, and there is less time per word.
    -- columns: time_limit (per word), max_errors, trial_count, switch_probability, conflict_ratio
    (27, 2, 4000), (27, 4, 3), (27, 5, 12), (27, 6, 0.20), (27, 9, 0.30),
    (28, 2, 3600), (28, 4, 2), (28, 5, 12), (28, 6, 0.25), (28, 9, 0.35),
    (29, 2, 3200), (29, 4, 2), (29, 5, 12), (29, 6, 0.30), (29, 9, 0.40),
    (30, 2, 2900), (30, 4, 2), (30, 5, 12), (30, 6, 0.35), (30, 9, 0.45),
    (31, 2, 2600), (31, 4, 2), (31, 5, 12), (31, 6, 0.40), (31, 9, 0.50),
    (32, 2, 2300), (32, 4, 2), (32, 5, 12), (32, 6, 0.45), (32, 9, 0.55),
    (33, 2, 2000), (33, 4, 1), (33, 5, 12), (33, 6, 0.50), (33, 9, 0.60),
    (34, 2, 1800), (34, 4, 1), (34, 5, 12), (34, 6, 0.55), (34, 9, 0.65),
    (35, 2, 1600), (35, 4, 1), (35, 5, 12), (35, 6, 0.60), (35, 9, 0.70),
    (36, 2, 1400), (36, 4, 1), (36, 5, 12), (36, 6, 0.65), (36, 9, 0.75),
    -- Signal Lights: more lights, more decoys showing a different colour, less time.
    -- columns: time_limit (per round), max_errors, trial_count, light_count, decoy_ratio
    (37, 2, 2000), (37, 4, 2), (37, 5, 12), (37, 11, 3), (37, 12, 0.25),
    (38, 2, 1800), (38, 4, 1), (38, 5, 12), (38, 11, 4), (38, 12, 0.30),
    (39, 2, 1600), (39, 4, 1), (39, 5, 12), (39, 11, 5), (39, 12, 0.40),
    (40, 2, 1400), (40, 4, 1), (40, 5, 12), (40, 11, 5), (40, 12, 0.50),
    (41, 2, 1300), (41, 4, 1), (41, 5, 12), (41, 11, 6), (41, 12, 0.55),
    (42, 2, 1200), (42, 4, 1), (42, 5, 12), (42, 11, 6), (42, 12, 0.60),
    (43, 2, 1100), (43, 4, 1), (43, 5, 12), (43, 11, 7), (43, 12, 0.70),
    (44, 2, 1000), (44, 4, 1), (44, 5, 12), (44, 11, 7), (44, 12, 0.75),
    (45, 2,  900), (45, 4, 1), (45, 5, 12), (45, 11, 8), (45, 12, 0.80),
    (46, 2,  800), (46, 4, 1), (46, 5, 12), (46, 11, 9), (46, 12, 0.85);

-- ---- Lookalikes catalog -----------------------------------------------------
-- Game 50 in the memory domain, levels 501-510 (level_number 1-10) and setting
-- types 50-57 of its own; it also uses the shared time_limit (2), max_errors (4)
-- and trial_count (5). backend/database/lookalikes_catalog.sql adds the same
-- rows to an existing database, and CI checks that both give the same catalog.
-- time_limit is the answer window per creature in ms; trial_count is creatures
-- per level. Each level has trial_count - 2 * (repeat_count + lure_count) = 4
-- foils (new creatures that are never repeated).
INSERT INTO game (game_id, domain_id, name, instructions) VALUES
    (50, 1, 'Lookalikes', 'Creatures appear one at a time. Press New if you haven''t seen it, Seen if it''s an exact repeat, or Lookalike if it''s a near-twin of one you saw earlier. Each level allows a few slips, shown before it starts.');

INSERT INTO setting_type (setting_type_id, name, unit, description) VALUES
    (50, 'repeat_count',     'trials',   'Lookalikes: creatures shown again exactly (the right answer is Seen).'),
    (51, 'lure_count',       'trials',   'Lookalikes: near-twins of an earlier creature (the right answer is Lookalike).'),
    (52, 'lag_min',          'trials',   'Lookalikes: fewest creatures between a creature and its repeat or lookalike; also the length of the all-new opening.'),
    (53, 'lag_max',          'trials',   'Lookalikes: most creatures between a creature and its repeat or lookalike.'),
    (54, 'lure_bin_min',     'bin',      'Lookalikes: the closest lookalike band used, from 1 (nearly identical) to 5 (clearly different).'),
    (55, 'lure_bin_max',     'bin',      'Lookalikes: the easiest lookalike band used, from 1 (nearly identical) to 5 (clearly different).'),
    (56, 'close_lure_count', 'trials',   'Lookalikes: how many of a level''s lookalikes use the closest band; the rest use the easiest band.'),
    (57, 'family_count',     'families', 'Lookalikes: kinds of creature (families) used in a level; fewer families make creatures more alike.');

INSERT INTO level (level_id, game_id, level_number) VALUES
    (501, 50, 1), (502, 50, 2), (503, 50, 3), (504, 50, 4), (505, 50, 5),
    (506, 50, 6), (507, 50, 7), (508, 50, 8), (509, 50, 9), (510, 50, 10);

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
                 'lure_bin_min', 'lure_bin_max', 'close_lure_count', 'family_count');

-- ---- sessions and gameplay --------------------------------------------------
INSERT INTO session (session_id, player_id, started_at, ended_at) VALUES
    (1, 1, '2026-11-01 09:00:00', '2026-11-01 09:20:00'),
    (2, 1, '2026-11-02 21:30:00', '2026-11-02 21:45:00'),
    (3, 2, '2026-11-01 12:10:00', '2026-11-01 12:30:00'),
    (4, 4, '2026-11-03 08:00:00', NULL);  -- still in progress

INSERT INTO check_in (session_id, hours_slept, caffeine_drinks, stress_level, exercised_today) VALUES
    (1, 8.0, 1, 2, TRUE),
    (2, 5.5, 3, 4, FALSE),
    (3, 7.0, 0, 1, TRUE);

-- A few hand-written plays, covering every game except Lookalikes (its plays
-- are generated at the end of this file, including two for ada_lovelace).
INSERT INTO game_play (play_id, session_id, game_id, started_at, finished_at) VALUES
    (1, 1, 3, '2026-11-01 09:01:00', '2026-11-01 09:06:00'),
    (2, 1, 4, '2026-11-01 09:07:00', '2026-11-01 09:12:00'),
    (3, 2, 3, '2026-11-02 21:31:00', '2026-11-02 21:35:00'),
    (4, 3, 3, '2026-11-01 12:11:00', '2026-11-01 12:15:00'),
    (5, 4, 4, '2026-11-03 08:01:00', NULL),
    (6, 1, 1, '2026-11-01 09:13:00', '2026-11-01 09:16:00'),
    (7, 1, 6, '2026-11-01 09:16:00', '2026-11-01 09:19:00'),
    (8, 2, 5, '2026-11-02 21:36:00', '2026-11-02 21:41:00'),
    (9, 3, 1, '2026-11-01 12:16:00', '2026-11-01 12:20:00');

-- Quick Match, Flexibility and Signal Lights: duration_ms is the total
-- answering time over the level's 12 rounds, and error_count its wrong
-- answers and timeouts.
-- Matrix: a level grows a pattern from 1 to 6 tiles, tapping back each round;
-- duration_ms is the tapping time over its rounds. One wrong tile or timeout
-- ends the game, so a failed level has 1 error.
-- Drift: a level is 5 rounds, error_count is lives lost, and a play ends when
-- the 5th life is lost.
INSERT INTO level_attempt (play_id, level_id, started_at, passed, duration_ms, error_count) VALUES
    -- play 1: Quick Match, passes levels 1-2, goes over the allowance on 3 -> score 2
    (1, 7,  '2026-11-01 09:01:05.000', TRUE,  9800, 1),
    (1, 8,  '2026-11-01 09:01:30.000', TRUE,  8900, 0),
    (1, 19, '2026-11-01 09:01:55.000', FALSE, 5600, 2),
    -- play 2: Drift, passes 1-3 losing 2 lives, loses the last 3 on level 4 -> score 3
    (2, 9,  '2026-11-01 09:07:05.000', TRUE,  9000, 1),
    (2, 10, '2026-11-01 09:07:25.000', TRUE,  8600, 0),
    (2, 11, '2026-11-01 09:07:45.000', TRUE,  8100, 1),
    (2, 12, '2026-11-01 09:08:05.000', FALSE, 6000, 3),
    -- play 3: tired session, Quick Match, passes 1 and fails 2 -> score 1
    (3, 7,  '2026-11-02 21:31:05.000', TRUE,  12500, 2),
    (3, 8,  '2026-11-02 21:31:30.000', FALSE, 4300, 2),
    -- play 4: Quick Match, passes 1-2, then times out on 3 -> score 2
    (4, 7,  '2026-11-01 12:11:05.000', TRUE,  8200, 0),
    (4, 8,  '2026-11-01 12:11:30.000', TRUE,  7700, 1),
    (4, 19, '2026-11-01 12:11:55.000', FALSE, 6600, 2),
    -- play 5: Drift in progress, passed level 1 so far -> score 1
    (5, 9,  '2026-11-03 08:01:05.000', TRUE,  9400, 0),
    -- play 6: Matrix, passes levels 1-4, taps a wrong tile on level 5 -> score 4
    (6, 1,  '2026-11-01 09:13:05.000', TRUE,  13100, 0),
    (6, 2,  '2026-11-01 09:13:45.000', TRUE,  12400, 0),
    (6, 3,  '2026-11-01 09:14:25.000', TRUE,  14200, 0),
    (6, 4,  '2026-11-01 09:15:05.000', TRUE,  14900, 0),
    (6, 5,  '2026-11-01 09:15:45.000', FALSE, 6300,  1),
    -- play 7: Signal Lights, passes levels 1-3, goes over the allowance on 4 -> score 3
    (7, 37, '2026-11-01 09:16:05.000', TRUE,  16800, 1),
    (7, 38, '2026-11-01 09:16:35.000', TRUE,  15100, 0),
    (7, 39, '2026-11-01 09:17:05.000', TRUE,  14300, 1),
    (7, 40, '2026-11-01 09:17:35.000', FALSE, 9800,  2),
    -- play 8: tired session, Flexibility, passes 1 and fails 2 -> score 1
    (8, 27, '2026-11-02 21:36:05.000', TRUE,  31200, 2),
    (8, 28, '2026-11-02 21:36:50.000', FALSE, 14500, 3),
    -- play 9: Matrix, passes levels 1-6, runs out of time on level 7 -> score 6
    (9, 1,  '2026-11-01 12:16:05.000', TRUE,  10800, 0),
    (9, 2,  '2026-11-01 12:16:40.000', TRUE,  11500, 0),
    (9, 3,  '2026-11-01 12:17:15.000', TRUE,  10900, 0),
    (9, 4,  '2026-11-01 12:17:50.000', TRUE,  12300, 0),
    (9, 5,  '2026-11-01 12:18:25.000', TRUE,  13100, 0),
    (9, 6,  '2026-11-01 12:19:00.000', TRUE,  14800, 0),
    (9, 47, '2026-11-01 12:19:35.000', FALSE, 15500, 1);

-- Demo players' sessions (see the players section above).
-- One row per session: its check-in and the score on each game (NULL = not
-- played): Quick Match, Drift, Matrix, Flexibility, Signal Lights and
-- Lookalikes. Dropped at the end of this file.
CREATE TEMPORARY TABLE demo_session (
    session_id      INT PRIMARY KEY,
    player_id       INT,
    started_at      DATETIME,
    hours_slept     DECIMAL(3,1),
    caffeine_drinks INT,
    stress_level    TINYINT,
    exercised_today BOOL,
    qm_score        INT,
    drift_score     INT,
    matrix_score    INT,
    flex_score      INT,
    signal_score    INT,
    lookalikes_score INT
);

INSERT INTO demo_session VALUES
    -- maya_chen: steady improvement on every game; the dips are short, stressed nights,
    (20101, 201, '2026-09-05 19:00:00', 7.0, 1, 3, FALSE,  3,  2, 3,    2,  2,    4),
    (20102, 201, '2026-09-12 10:00:00', 8.0, 0, 2, TRUE,   4,  3, 3,    3,  4, NULL),
    (20103, 201, '2026-09-20 21:00:00', 5.0, 3, 5, FALSE,  2,  2, 3,    2,  2,    3),
    (20104, 201, '2026-09-27 09:30:00', 7.5, 1, 2, TRUE,   5,  4, 6,    4,  4,    5),
    (20105, 201, '2026-10-04 20:00:00', 6.5, 2, 3, FALSE,  5,  5, 6, NULL,  6,    5),
    (20106, 201, '2026-10-12 08:00:00', 5.5, 2, 4, FALSE,  4,  4, 3,    4,  3, NULL),
    (20107, 201, '2026-10-19 18:30:00', 8.5, 0, 1, TRUE,   7,  6, 6,    6,  6,    6),
    (20108, 201, '2026-10-27 22:00:00', 5.5, 0, 4, FALSE,  4,  3, 6,    4,  4,    4),
    (20109, 201, '2026-11-08 10:00:00', 7.0, 1, 2, TRUE,   7,  7, 9,    7,  8, NULL),
    (20110, 201, '2026-11-20 09:00:00', 9.0, 1, 1, TRUE,   8,  8, 9,    8,  8,    7),
    -- leo_martins: high scores from the start,
    (20201, 202, '2026-09-10 16:00:00', 8.0, 1, 2, TRUE,   7,  7, 6,    7,  8,    7),
    (20202, 202, '2026-09-17 16:30:00', 7.5, 1, 2, TRUE,   8,  8, 9,    8,  8, NULL),
    (20203, 202, '2026-09-29 23:00:00', 6.0, 2, 3, FALSE,  7,  7, 6,    7,  7,    7),
    (20204, 202, '2026-10-09 15:00:00', 8.5, 0, 1, TRUE,   9,  9, 9,    8,  9,    8),
    (20205, 202, '2026-10-23 17:00:00', 7.0, 1, 3, TRUE,   9,  8, 9,    9,  9, NULL),
    (20206, 202, '2026-11-06 16:00:00', 8.0, 2, 2, TRUE,  10,  9, 9,    9,  9,    8),
    (20207, 202, '2026-11-13 16:00:00', 7.5, 1, 2, TRUE,   9,  9, 9, NULL, 10,    9),
    (20208, 202, '2026-11-19 22:30:00', 5.5, 3, 4, FALSE,  8,  7, 6,    7,  8, NULL),
    (20209, 202, '2026-11-24 16:00:00', 8.0, 1, 1, TRUE,  10, 10, 9,   10, 10,    9),
    (20210, 202, '2026-11-28 15:30:00', 8.5, 0, 2, TRUE,  10,  9, 9,    9, 10,    9),
    -- omar_haddad: slow on Quick Match and weak on Lookalikes (memory for detail fades with
    -- age), but strong on Drift and Flexibility,
    (20301, 203, '2026-09-03 08:00:00', 7.5, 1, 1, TRUE,   3,  6, 3,    5,  4,    2),
    (20302, 203, '2026-09-10 08:15:00', 8.0, 1, 1, TRUE,   3,  7, 6,    5,  4, NULL),
    (20303, 203, '2026-09-17 08:00:00', 7.0, 0, 2, TRUE,   4,  7, 3,    6,  5,    3),
    (20304, 203, '2026-09-24 08:30:00', 6.5, 1, 2, FALSE,  3,  6, 3,    5,  4, NULL),
    (20305, 203, '2026-10-01 08:00:00', 8.0, 1, 1, TRUE,   4,  8, 6,    6,  5,    3),
    (20306, 203, '2026-10-15 08:00:00', 7.5, 1, 1, TRUE,   5,  8, 6,    6,  5, NULL),
    (20307, 203, '2026-10-29 08:15:00', 8.5, 0, 1, TRUE,   4,  9, 6,    7,  6,    4),
    (20308, 203, '2026-11-12 08:00:00', 8.0, 1, 2, TRUE,   5,  8, 6,    6,  5,    3),
    (20309, 203, '2026-11-19 08:00:00', 7.5, 1, 1, TRUE,   4,  9, 6,    7,  6, NULL),
    (20310, 203, '2026-11-26 08:15:00', 8.0, 1, 2, TRUE,   5,  9, 6,    7,  6,    4),
    -- priya_nair: short nights; compare the ones with and without caffeine,
    (20401, 204, '2026-09-08 06:30:00', 5.0, 2, 4, FALSE,  5,  5, 6,    5,  4,    5),
    (20402, 204, '2026-09-15 06:30:00', 5.5, 0, 4, FALSE,  3,  3, 3,    3,  3,    3),
    (20403, 204, '2026-09-22 07:00:00', 7.5, 1, 2, TRUE,   6,  6, 6,    6,  6, NULL),
    (20404, 204, '2026-09-30 06:15:00', 4.5, 3, 5, FALSE,  4,  4, 3,    4,  4,    4),
    (20405, 204, '2026-10-07 06:30:00', 5.5, 2, 3, FALSE,  5,  6, 6,    5,  6, NULL),
    (20406, 204, '2026-10-21 06:45:00', 5.0, 0, 4, FALSE,  3,  2, 3,    3,  3,    3),
    (20407, 204, '2026-11-04 07:00:00', 8.0, 1, 2, TRUE,   7,  7, 9,    7,  7,    6),
    (20408, 204, '2026-11-18 06:30:00', 5.5, 1, 3, FALSE,  5,  5, 6,    5,  5, NULL),
    (20409, 204, '2026-11-23 06:30:00', 5.0, 2, 4, FALSE,  5,  5, 6,    6,  6,    5),
    (20410, 204, '2026-11-29 07:00:00', 4.5, 0, 5, FALSE,  2,  3, 3,    2,  2,    2);

INSERT INTO session (session_id, player_id, started_at, ended_at)
SELECT session_id, player_id, started_at, started_at + INTERVAL 35 MINUTE
FROM demo_session;

INSERT INTO check_in (session_id, hours_slept, caffeine_drinks, stress_level, exercised_today)
SELECT session_id, hours_slept, caffeine_drinks, stress_level, exercised_today
FROM demo_session;

-- The same scores as one row per (session, game), which is easier to join.
CREATE TEMPORARY TABLE demo_score (
    session_id INT,
    game_id    INT,
    score      INT,
    PRIMARY KEY (session_id, game_id)
);

-- (One INSERT per game: MySQL can't read a temporary table twice in one query.)
INSERT INTO demo_score SELECT session_id, 1,  matrix_score     FROM demo_session WHERE matrix_score IS NOT NULL;
INSERT INTO demo_score SELECT session_id, 3,  qm_score         FROM demo_session WHERE qm_score IS NOT NULL;
INSERT INTO demo_score SELECT session_id, 4,  drift_score      FROM demo_session WHERE drift_score IS NOT NULL;
INSERT INTO demo_score SELECT session_id, 5,  flex_score       FROM demo_session WHERE flex_score IS NOT NULL;
INSERT INTO demo_score SELECT session_id, 6,  signal_score     FROM demo_session WHERE signal_score IS NOT NULL;
INSERT INTO demo_score SELECT session_id, 50, lookalikes_score FROM demo_session WHERE lookalikes_score IS NOT NULL;

-- When each game is played within a 35-minute session: a 6-minute slot each.
-- Lookalikes comes after them (see the end of this file).
CREATE TEMPORARY TABLE play_slot (
    game_id      INT PRIMARY KEY,
    start_minute INT
);

INSERT INTO play_slot VALUES (1, 1), (3, 8), (4, 15), (5, 22), (6, 29);

INSERT INTO game_play (play_id, session_id, game_id, started_at, finished_at)
SELECT ds.session_id * 10 + ds.game_id,
       ds.session_id,
       ds.game_id,
       se.started_at + INTERVAL ps.start_minute MINUTE,
       se.started_at + INTERVAL (ps.start_minute + 6) MINUTE
FROM demo_score ds
JOIN play_slot ps ON ps.game_id = ds.game_id
JOIN session se   ON se.session_id = ds.session_id;

-- ============================================================================
-- Simulated players, so the cohort stats queries have enough data to compare.
-- Arithmetic on the row number (MOD, DIV) stands in for randomness, so every
-- rebuild produces the same data. IDs are derived rather than auto-assigned:
--   player_id  = 100 + i                          (101-180)
--   session_id = player_id * 100 + session number (10101-18008)
--   play_id    = session_id * 10 + game_id
-- The inserts below only generate rows in these ranges, so they leave the
-- demo players (201-204) alone. Birthdays fall between 1953 and 2008, so no
-- simulated player is in the 90-99 age group that the stats store tests use.
-- ============================================================================

INSERT INTO player (player_id, username, birthday, gender, occupation, education_level)
WITH RECURSIVE n AS (
    SELECT 1 AS i UNION ALL SELECT i + 1 FROM n WHERE i < 80
),
aged AS (
    SELECT i, birthday, TIMESTAMPDIFF(YEAR, birthday, '2026-11-01') AS age
    FROM (SELECT i, DATE_SUB('2008-06-01', INTERVAL MOD(i * 2477, 20000) DAY) AS birthday FROM n) b
)
SELECT 100 + i,
       CONCAT('sim_player_', LPAD(i, 3, '0')),
       birthday,
       ELT(1 + MOD(i * 7 + i DIV 9, 9),
           'female', 'male', 'female', 'male', 'female', 'male', 'non_binary', 'other', 'prefer_not_to_say'),
       CASE
           WHEN age < 23 AND MOD(i, 4) <> 0 THEN 'student'
           WHEN age >= 65 AND MOD(i, 3) <> 0 THEN 'retired'
           ELSE ELT(1 + MOD(i * 5 + i DIV 3, 9), 'technology', 'healthcare', 'education', 'business',
                    'trades', 'arts_media', 'service', 'unemployed', 'other')
       END,
       CASE
           WHEN MOD(i, 13) = 0 THEN NULL
           WHEN age < 20 THEN ELT(1 + MOD(i, 2), 'high_school', 'less_than_high_school')
           WHEN age < 23 THEN ELT(1 + MOD(i, 3), 'high_school', 'some_college', 'some_college')
           ELSE ELT(1 + MOD(i * 3 + i DIV 4, 7), 'less_than_high_school', 'high_school', 'some_college',
                    'associate', 'bachelor', 'master', 'doctorate')
       END
FROM aged;

-- 2 to 8 sessions each, spread over September and October 2026.
INSERT INTO session (session_id, player_id, started_at, ended_at)
SELECT session_id, player_id, started_at, started_at + INTERVAL 35 MINUTE
FROM (
    WITH RECURSIVE n AS (SELECT 1 AS s UNION ALL SELECT s + 1 FROM n WHERE s < 8)
    SELECT p.player_id * 100 + n.s AS session_id,
           p.player_id,
           TIMESTAMP('2026-09-01 07:00:00')
               + INTERVAL (n.s * 6 + MOD(p.player_id, 5)) DAY
               + INTERVAL MOD(p.player_id * 13 + n.s * 7, 15) HOUR AS started_at
    FROM player p
    JOIN n ON n.s <= 2 + MOD(p.player_id * 3, 7)
    WHERE p.player_id BETWEEN 101 AND 199
) planned;

-- About 4 in 5 sessions start with a check-in.
INSERT INTO check_in (session_id, hours_slept, caffeine_drinks, stress_level, exercised_today)
SELECT session_id,
       4.5 + MOD(session_id * 7, 9) * 0.5,
       MOD(session_id * 3, 5),
       1 + MOD(session_id * 11 + session_id DIV 100, 5),
       MOD(session_id + session_id DIV 100, 3) = 0
FROM session
WHERE session_id BETWEEN 10000 AND 19999 AND MOD(session_id * 7 + session_id DIV 100, 5) <> 0;

-- Every game except Lookalikes (added at the end of this file), in its slot.
-- Each session skips a game about 1 time in 4, so most sessions play 3 to 5.
INSERT INTO game_play (play_id, session_id, game_id, started_at, finished_at)
SELECT se.session_id * 10 + ps.game_id,
       se.session_id,
       ps.game_id,
       se.started_at + INTERVAL ps.start_minute MINUTE,
       se.started_at + INTERVAL (ps.start_minute + 6) MINUTE
FROM session se
JOIN play_slot ps
WHERE se.session_id BETWEEN 10000 AND 19999
  AND MOD(se.session_id * 7 + ps.game_id * (3 + MOD(se.player_id, 4)), 11) >= 3;

-- Each play passes levels 1..score and fails the next one (if there is one).
-- A demo player's score is the one written in demo_session. Otherwise it
-- comes from a per-player skill plus education, practice (later sessions do
-- better), the check-in (sleep, caffeine, stress, exercise), a decline with
-- age (steepest on Quick Match, the processing-speed game; none on Drift), and
-- some noise. Skill is mostly per player, with a smaller per-game part, so a
-- player is not equally good at everything.
--
-- Quick Match (3), Flexibility (5) and Signal Lights (6): time_limit is per
-- round, so a level's duration is a fraction of trial_count * time_limit. A
-- passed level stays within max_errors; a failed one goes over it, which ends
-- the level early.
--
-- Matrix (1): a level grows a pattern from 1 to sequence_length tiles, and
-- each round is tapped back within time_limit. A passed level has no errors;
-- the failed one has the single wrong tile or timeout that ended the game.
--
-- Drift (game 4) plays differently: a level is 5 rounds, time_limit is per
-- round, and there is no max_errors, only 5 lives for the whole play.
--   * Passed level: duration is about 5 rounds' worth of time, and 0 or 1
--     mistakes. The play's first 4 mistakes are kept, so a passed level always
--     leaves a life.
--   * Failed level (only if score < 10): it ends when the last life is lost, so
--     the play's mistakes total exactly 5. It gets whatever the passed levels
--     left, and 1 to 5 rounds were played (at least one per mistake).
INSERT INTO level_attempt (play_id, level_id, started_at, passed, duration_ms, error_count)
WITH play_score AS (
    SELECT gp.play_id, gp.game_id, gp.started_at,
           0.7 * p.skill + 0.3 * MOD(p.player_id * 17 + gp.game_id * 41, 100) / 100 AS skill,
           -- the demo players' scores are hand-written in demo_session
           COALESCE(ds.score,
           LEAST(gm.max_level, GREATEST(0, FLOOR((gm.max_level + 1) * (
                 0.15
               + 0.45 * (0.7 * p.skill + 0.3 * MOD(p.player_id * 17 + gp.game_id * 41, 100) / 100)
               + 0.03 * COALESCE(p.education_level + 0, 3)
               - CASE gp.game_id WHEN 3 THEN 0.004 WHEN 1 THEN 0.003 WHEN 4 THEN 0 ELSE 0.002 END
                 * GREATEST(0, p.age - 30)
               + 0.03 * MOD(se.session_id, 100)
               + 0.04 * COALESCE(ci.hours_slept - 7, 0)
               - 0.03 * COALESCE(ci.stress_level - 3, 0)
               + 0.03 * COALESCE(ci.exercised_today, 0)
               -- a coffee or two helps, more so after a short night; more adds nothing
               + CASE WHEN ci.caffeine_drinks BETWEEN 1 AND 2
                      THEN IF(ci.hours_slept < 6, 0.08, 0.03) ELSE 0 END
               + (MOD(gp.play_id * 31, 21) - 10) / 100
           ))))) AS score
    FROM game_play gp
    JOIN session se ON se.session_id = gp.session_id
    JOIN (SELECT player_id, education_level,
                 TIMESTAMPDIFF(YEAR, birthday, '2026-11-01') AS age,
                 MOD(player_id * 53, 100) / 100 AS skill
          FROM player) p
        ON p.player_id = se.player_id
    LEFT JOIN check_in ci ON ci.session_id = se.session_id
    LEFT JOIN demo_score ds ON ds.session_id = gp.session_id AND ds.game_id = gp.game_id
    JOIN (SELECT game_id, MAX(level_number) AS max_level FROM level GROUP BY game_id) gm
        ON gm.game_id = gp.game_id
    WHERE gp.play_id > 100000
),
levels_played AS (
    -- One row per level the play attempted, with Drift's mistake on passed levels.
    SELECT ps.play_id, ps.game_id, ps.started_at, ps.skill, ps.score,
           l.level_id, l.level_number,
           time_limit.setting_value AS time_limit,
           max_errors.setting_value AS max_errors,
           trial_count.setting_value AS trial_count,
           sequence_length.setting_value AS sequence_length,
           l.level_number <= ps.score AS passed,
           IF(ps.game_id = 4 AND l.level_number <= ps.score
                  AND MOD(ps.play_id DIV 10 + l.level_number * 7, 3) = 0, 1, 0) AS drift_mistake
    FROM play_score ps
    JOIN level l ON l.game_id = ps.game_id AND l.level_number <= ps.score + 1
    JOIN level_setting time_limit ON time_limit.level_id = l.level_id AND time_limit.setting_type_id = 2
    LEFT JOIN level_setting max_errors ON max_errors.level_id = l.level_id AND max_errors.setting_type_id = 4
    LEFT JOIN level_setting trial_count ON trial_count.level_id = l.level_id AND trial_count.setting_type_id = 5
    LEFT JOIN level_setting sequence_length
        ON sequence_length.level_id = l.level_id AND sequence_length.setting_type_id = 1
),
drift_mistakes AS (
    SELECT lp.*,
           SUM(drift_mistake) OVER (PARTITION BY play_id ORDER BY level_number) AS mistakes_through,
           LEAST(4, SUM(drift_mistake) OVER (PARTITION BY play_id))             AS mistakes_kept
    FROM levels_played lp
),
drift_errors AS (
    SELECT dm.*,
           CASE WHEN passed THEN IF(mistakes_through <= 4, drift_mistake, 0)
                ELSE 5 - mistakes_kept
           END AS drift_error_count
    FROM drift_mistakes dm
)
SELECT de.play_id,
       de.level_id,
       de.started_at + INTERVAL (de.level_number * 30) SECOND,
       de.passed,
       CASE
           -- Matrix: tapping back every round of the level, or the rounds before the wrong tile
           WHEN de.game_id = 1
               THEN ROUND(IF(de.passed, 1.5, (1 + MOD(de.play_id, 3)) / 4)
                          * de.time_limit
                          * LEAST(0.9, 0.35 + 0.4 * (1 - de.skill) + MOD(de.play_id * 7 + de.level_number * 13, 20) / 200))
           WHEN de.game_id = 4
               THEN ROUND(IF(de.passed, 5, LEAST(5, GREATEST(de.drift_error_count, 1 + MOD(de.play_id, 5))))
                          * de.time_limit
                          * LEAST(0.9, 0.4 + 0.4 * (1 - de.skill) + MOD(de.play_id * 7 + de.level_number * 13, 20) / 200))
           WHEN de.passed
               THEN ROUND(de.trial_count * de.time_limit
                          * LEAST(0.95, 0.45 + 0.4 * (1 - de.skill) + MOD(de.play_id * 7 + de.level_number * 13, 20) / 100))
           -- failed: stopped after 3 to 10 comparisons, answering slowly
           ELSE ROUND((3 + MOD(de.play_id, 8)) * de.time_limit * 0.8)
       END,
       CASE
           WHEN de.game_id = 4 THEN de.drift_error_count
           WHEN de.game_id = 1 THEN IF(de.passed, 0, 1)
           WHEN de.passed THEN MOD(de.play_id DIV 10 + de.level_number * 5, de.max_errors + 1)
           ELSE de.max_errors + 1 + MOD(de.play_id, 2)
       END
FROM drift_errors de;

-- ============================================================================
-- Lookalikes plays, generated like the Quick Match and Drift plays above.
--   * Plays: for simulated players, sessions with MOD(session_id + player_id, 2)
--     = 0, at most the first 4 per player; ada_lovelace's two sessions (1: rested
--     check-in, 2: under 6 hours of sleep); and the demo players' sessions with a
--     Lookalikes score in demo_session. play_id = 1000000 + session_id, started 50
--     minutes into its session; the session's ended_at is extended to cover the play.
--   * Score: the demo players' is hand-written. Otherwise a per-player memory skill, minus a decline with age (detail memory
--     fades from the mid-20s), plus practice (later plays do better), the
--     check-in (sleep, stress, exercise) and some noise.
--   * Attempts: levels 1..score are passed and the next one is failed. Every
--     level is played to the end, so a failed level has max_errors + 1 or + 2
--     slips; duration_ms is the answering time over the level's trial_count
--     creatures, slower with age.
-- ============================================================================

CREATE TEMPORARY TABLE la_play (
    play_id    INT PRIMARY KEY,
    session_id INT,
    started_at DATETIME,
    age        INT,
    score      INT
);

INSERT INTO la_play (play_id, session_id, started_at, age, score)
SELECT 1000000 + s.session_id,
       s.session_id,
       s.started_at + INTERVAL 50 MINUTE,
       TIMESTAMPDIFF(YEAR, p.birthday, DATE(s.started_at)),
       COALESCE(s.demo_score, LEAST(10, GREATEST(0, FLOOR(11 * (
             0.35
           + 0.45 * MOD(p.player_id * 37, 100) / 100
           - 0.008 * GREATEST(0, TIMESTAMPDIFF(YEAR, p.birthday, DATE(s.started_at)) - 25)
           + 0.04 * LN(s.play_number)
           + 0.04 * COALESCE(ci.hours_slept - 7, 0)
           - 0.03 * COALESCE(ci.stress_level - 3, 0)
           + 0.03 * COALESCE(ci.exercised_today, 0)
           + (MOD(s.session_id * 31, 21) - 10) / 100
       )))))
FROM (
    SELECT se.session_id, se.player_id, se.started_at, ds.score AS demo_score,
           ROW_NUMBER() OVER (PARTITION BY se.player_id ORDER BY se.started_at, se.session_id) AS play_number
    FROM session se
    JOIN player pl ON pl.player_id = se.player_id
    LEFT JOIN demo_score ds ON ds.session_id = se.session_id AND ds.game_id = 50
    WHERE (se.session_id BETWEEN 10000 AND 19999 AND MOD(se.session_id + se.player_id, 2) = 0)
       OR (pl.username = 'ada_lovelace' AND se.session_id IN (1, 2))
       OR ds.score IS NOT NULL
) s
JOIN player p ON p.player_id = s.player_id
LEFT JOIN check_in ci ON ci.session_id = s.session_id
WHERE s.play_number <= 4 OR s.demo_score IS NOT NULL;

-- Each level takes 150 s, and the play ends 2 minutes after its last level starts.
INSERT INTO game_play (play_id, session_id, game_id, started_at, finished_at)
SELECT play_id, session_id, 50, started_at,
       started_at + INTERVAL (LEAST(10, score + 1) * 150 + 120) SECOND
FROM la_play;

-- A session ends a minute after its Lookalikes play does (it was 35 minutes long
-- before, and the play starts 50 minutes in).
UPDATE session se
JOIN game_play gp ON gp.session_id = se.session_id AND gp.game_id = 50
SET se.ended_at = GREATEST(COALESCE(se.ended_at, gp.finished_at), gp.finished_at + INTERVAL 1 MINUTE);

INSERT INTO level_attempt (play_id, level_id, started_at, passed, duration_ms, error_count)
SELECT lp.play_id,
       l.level_id,
       lp.started_at + INTERVAL (l.level_number * 150) SECOND,
       l.level_number <= lp.score,
       ROUND(tc.setting_value
             * (700 + 6 * GREATEST(0, lp.age - 20) + MOD(lp.play_id * 7 + l.level_number * 13, 300))),
       IF(l.level_number <= lp.score,
          MOD(lp.play_id DIV 10 + l.level_number * 5, me.setting_value + 1),
          me.setting_value + 1 + MOD(lp.play_id, 2))
FROM la_play lp
JOIN level l          ON l.game_id = 50 AND l.level_number <= LEAST(10, lp.score + 1)
JOIN level_setting tc ON tc.level_id = l.level_id AND tc.setting_type_id = 5   -- trial_count
JOIN level_setting me ON me.level_id = l.level_id AND me.setting_type_id = 4   -- max_errors
ORDER BY lp.play_id, l.level_number;

DROP TEMPORARY TABLE la_play;
DROP TEMPORARY TABLE play_slot;
DROP TEMPORARY TABLE demo_score;
DROP TEMPORARY TABLE demo_session;
