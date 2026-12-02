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
    (1, 1, 'Matrix',          'Watch the tiles light up, then tap them back in the same order. Each round adds one tile to the pattern, until a wrong tile or running out of time.'),
    (2, 2, 'Odd One Out',     'Tap the single shape that differs from the rest before time runs out.'),
    (3, 3, 'Quick Match',     'Remember th-e first symbol. For each new symbol, press right for Same or left for Different compared with the immediately previous symbol. Complete every comparison within the per-symbol time limit and stay within the error allowance to pass. Wrong answers and timeouts each count as one error.'),
    (4, 4, 'Drift',           'Follow the cars. If a red car is driving, tap the arrow for the way it is moving. If a blue car is drifting, with tire smoke and skid marks, tap the arrow for the way it is facing. Ignore the grey cars, they are only there to distract you.'),
    (6, 2, 'Signal Lights', 'A row of traffic lights appears and one is outlined. Press left if its top lamp is lit, down if its middle lamp is lit or right if its bottom lamp is lit. Ignore the other lights; they often show a different colour. Answer within the time limit and stay within the error allowance to pass. Wrong answers and timeouts each count as one error.');

INSERT INTO setting_type (setting_type_id, name, unit, description) VALUES
    (1,  'sequence_length',     'items',  'Number of items the player must remember.'),
    (2,  'time_limit',          'ms',     'Time allowed to answer (per round in Drift); slower counts as a fail.'),
    (3,  'grid_size',           'cells',  'Number of cells on the board.'),
    (4,  'max_errors',          'errors', 'Most errors allowed while still passing the level (not used by Drift, which gives lives instead).'),
    (5,  'trial_count',         'trials', 'Number of comparisons (rounds) per level in Quick Match and Signal Lights.'),
    (6,  'switch_probability',  'ratio',  'Chance the cars switch between driving and drifting from one round to the next.'),
    (7,  'car_count',           'cars',   'Cars to follow on the road at once.'),
    (8,  'move_speed',          'px/s',   'How fast the cars move across the screen.'),
    (9,  'conflict_ratio',      'ratio',  'Share of rounds where the cars'' facing and movement directions differ.'),
    (10, 'distractor_count',    'cars',   'Grey cars that drive straight the opposite way to the cars to follow, as distractions; 0 for none.'),
    (11, 'light_count',         'lights', 'Traffic lights in the Signal Lights row, including the outlined one.'),
    (12, 'decoy_ratio',         'ratio',  'Share of the other Signal Lights showing a different colour from the outlined light.');

INSERT INTO level (level_id, game_id, level_number) VALUES
    (1, 1, 1), (2, 1, 2), (3, 1, 3),
    (4, 2, 1), (5, 2, 2), (6, 2, 3),
    (7, 3, 1), (8, 3, 2),
    (9, 4, 1),  (10, 4, 2), (11, 4, 3), (12, 4, 4), (13, 4, 5),
    (14, 4, 6), (15, 4, 7), (16, 4, 8), (17, 4, 9), (18, 4, 10),
    (19, 3, 3), (20, 3, 4), (21, 3, 5), (22, 3, 6),
    (23, 3, 7), (24, 3, 8), (25, 3, 9), (26, 3, 10),
    (37, 6, 1), (38, 6, 2), (39, 6, 3), (40, 6, 4), (41, 6, 5),
    (42, 6, 6), (43, 6, 7), (44, 6, 8), (45, 6, 9), (46, 6, 10);

INSERT INTO level_setting (level_id, setting_type_id, setting_value) VALUES
    -- Matrix: the pattern lengths where each level is passed (the game itself is endless)
    (1, 1, 3),  (1, 2, 10000), (1, 4, 0),
    (2, 1, 5),  (2, 2, 10000), (2, 4, 0),
    (3, 1, 7),  (3, 2,  8000), (3, 4, 0),
    -- Odd One Out: bigger grids, less time, no errors allowed
    (4, 3, 9),  (4, 2, 5000),  (4, 4, 0),
    (5, 3, 16), (5, 2, 4000),  (5, 4, 0),
    (6, 3, 25), (6, 2, 3000),  (6, 4, 0),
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

-- Gameplay covers the implemented games only: Quick Match (3) and Drift (4).
-- Matrix, Odd One Out and Signal Lights stay in the catalog but have no plays yet.
INSERT INTO game_play (play_id, session_id, game_id, started_at, finished_at) VALUES
    (1, 1, 3, '2026-11-01 09:01:00', '2026-11-01 09:06:00'),
    (2, 1, 4, '2026-11-01 09:07:00', '2026-11-01 09:12:00'),
    (3, 2, 3, '2026-11-02 21:31:00', '2026-11-02 21:35:00'),
    (4, 3, 3, '2026-11-01 12:11:00', '2026-11-01 12:15:00'),
    (5, 4, 4, '2026-11-03 08:01:00', NULL);

-- Quick Match: duration_ms is the total answering time over the level's 12
-- comparisons, and error_count its wrong answers and timeouts.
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
    (5, 9,  '2026-11-03 08:01:05.000', TRUE,  9400, 0);

-- Demo players' sessions (see the players section above).
-- One row per session: its check-in and the score on each game (NULL = not
-- played). Dropped at the end of this file.
CREATE TEMPORARY TABLE demo_session (
    session_id      INT PRIMARY KEY,
    player_id       INT,
    started_at      DATETIME,
    hours_slept     DECIMAL(3,1),
    caffeine_drinks INT,
    stress_level    TINYINT,
    exercised_today BOOL,
    qm_score        INT,
    drift_score     INT
);

INSERT INTO demo_session VALUES
    -- maya_chen: steady improvement; the dips are short, stressed nights
    (20101, 201, '2026-09-05 19:00:00', 7.0, 1, 3, FALSE, 3, 2),
    (20102, 201, '2026-09-12 10:00:00', 8.0, 0, 2, TRUE,  4, 3),
    (20103, 201, '2026-09-20 21:00:00', 5.0, 3, 5, FALSE, 2, 2),
    (20104, 201, '2026-09-27 09:30:00', 7.5, 1, 2, TRUE,  5, 4),
    (20105, 201, '2026-10-04 20:00:00', 6.5, 2, 3, FALSE, 5, 5),
    (20106, 201, '2026-10-12 08:00:00', 5.5, 2, 4, FALSE, 4, 4),
    (20107, 201, '2026-10-19 18:30:00', 8.5, 0, 1, TRUE,  7, 6),
    (20108, 201, '2026-10-27 22:00:00', 5.5, 0, 4, FALSE, 4, 3),
    (20109, 201, '2026-11-08 10:00:00', 7.0, 1, 2, TRUE,  7, 7),
    (20110, 201, '2026-11-20 09:00:00', 9.0, 1, 1, TRUE,  8, 8),
    -- leo_martins: high scores from the start
    (20201, 202, '2026-09-10 16:00:00', 8.0, 1, 2, TRUE,  7,  7),
    (20202, 202, '2026-09-17 16:30:00', 7.5, 1, 2, TRUE,  8,  8),
    (20203, 202, '2026-09-29 23:00:00', 6.0, 2, 3, FALSE, 7,  7),
    (20204, 202, '2026-10-09 15:00:00', 8.5, 0, 1, TRUE,  9,  9),
    (20205, 202, '2026-10-23 17:00:00', 7.0, 1, 3, TRUE,  9,  8),
    (20206, 202, '2026-11-06 16:00:00', 8.0, 2, 2, TRUE,  10, 9),
    (20207, 202, '2026-11-13 16:00:00', 7.5, 1, 2, TRUE,  9,  9),
    (20208, 202, '2026-11-19 22:30:00', 5.5, 3, 4, FALSE, 8,  7),
    (20209, 202, '2026-11-24 16:00:00', 8.0, 1, 1, TRUE,  10, 10),
    (20210, 202, '2026-11-28 15:30:00', 8.5, 0, 2, TRUE,  10, 9),
    -- omar_haddad: Quick Match 3-5, Drift 6-9
    (20301, 203, '2026-09-03 08:00:00', 7.5, 1, 1, TRUE,  3, 6),
    (20302, 203, '2026-09-10 08:15:00', 8.0, 1, 1, TRUE,  3, 7),
    (20303, 203, '2026-09-17 08:00:00', 7.0, 0, 2, TRUE,  4, 7),
    (20304, 203, '2026-09-24 08:30:00', 6.5, 1, 2, FALSE, 3, 6),
    (20305, 203, '2026-10-01 08:00:00', 8.0, 1, 1, TRUE,  4, 8),
    (20306, 203, '2026-10-15 08:00:00', 7.5, 1, 1, TRUE,  5, 8),
    (20307, 203, '2026-10-29 08:15:00', 8.5, 0, 1, TRUE,  4, 9),
    (20308, 203, '2026-11-12 08:00:00', 8.0, 1, 2, TRUE,  5, 8),
    (20309, 203, '2026-11-19 08:00:00', 7.5, 1, 1, TRUE,  4, 9),
    (20310, 203, '2026-11-26 08:15:00', 8.0, 1, 2, TRUE,  5, 9),
    -- priya_nair: short nights; compare the ones with and without caffeine
    (20401, 204, '2026-09-08 06:30:00', 5.0, 2, 4, FALSE, 5, 5),
    (20402, 204, '2026-09-15 06:30:00', 5.5, 0, 4, FALSE, 3, 3),
    (20403, 204, '2026-09-22 07:00:00', 7.5, 1, 2, TRUE,  6, 6),
    (20404, 204, '2026-09-30 06:15:00', 4.5, 3, 5, FALSE, 4, 4),
    (20405, 204, '2026-10-07 06:30:00', 5.5, 2, 3, FALSE, 5, 6),
    (20406, 204, '2026-10-21 06:45:00', 5.0, 0, 4, FALSE, 3, 2),
    (20407, 204, '2026-11-04 07:00:00', 8.0, 1, 2, TRUE,  7, 7),
    (20408, 204, '2026-11-18 06:30:00', 5.5, 1, 3, FALSE, 5, 5),
    (20409, 204, '2026-11-23 06:30:00', 5.0, 2, 4, FALSE, 5, 5),
    (20410, 204, '2026-11-29 07:00:00', 4.5, 0, 5, FALSE, 2, 3);

INSERT INTO session (session_id, player_id, started_at, ended_at)
SELECT session_id, player_id, started_at, started_at + INTERVAL 35 MINUTE
FROM demo_session;

INSERT INTO check_in (session_id, hours_slept, caffeine_drinks, stress_level, exercised_today)
SELECT session_id, hours_slept, caffeine_drinks, stress_level, exercised_today
FROM demo_session;

-- Same timing as the simulated plays: Quick Match 12 minutes in, Drift 24.
INSERT INTO game_play (play_id, session_id, game_id, started_at, finished_at)
SELECT ds.session_id * 10 + g.game_id,
       ds.session_id,
       g.game_id,
       ds.started_at + INTERVAL ((g.game_id - 2) * 12) MINUTE,
       ds.started_at + INTERVAL ((g.game_id - 2) * 12 + 10) MINUTE
FROM demo_session ds
JOIN game g ON (g.game_id = 3 AND ds.qm_score IS NOT NULL)
            OR (g.game_id = 4 AND ds.drift_score IS NOT NULL);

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

-- Only the implemented games, Quick Match (3) and Drift (4). Most sessions play
-- both; the rest play one of them.
INSERT INTO game_play (play_id, session_id, game_id, started_at, finished_at)
SELECT se.session_id * 10 + g.game_id,
       se.session_id,
       g.game_id,
       se.started_at + INTERVAL ((g.game_id - 2) * 12) MINUTE,
       se.started_at + INTERVAL ((g.game_id - 2) * 12 + 10) MINUTE
FROM session se
JOIN game g ON g.game_id IN (3, 4)
WHERE se.session_id BETWEEN 10000 AND 19999
  AND MOD(se.session_id + g.game_id * (1 + MOD(se.player_id, 3)), 5) <> 0;

-- Each play passes levels 1..score and fails the next one (if there is one).
-- A demo player's score is the one written in demo_session. Otherwise it
-- comes from a per-player skill plus education, practice (later sessions do
-- better), the check-in (sleep, caffeine, stress, exercise), a decline with
-- age on the processing-speed game, and some noise.
--
-- Quick Match (game 3): time_limit is per comparison, so a level's duration is
-- a fraction of trial_count * time_limit. A passed level stays within
-- max_errors; a failed one goes over it, which ends the level early.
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
    SELECT gp.play_id, gp.game_id, gp.started_at, skill,
           -- the demo players' scores are hand-written in demo_session
           COALESCE(IF(gp.game_id = 3, ds.qm_score, ds.drift_score),
           LEAST(gm.max_level, GREATEST(0, FLOOR((gm.max_level + 1) * (
                 0.15
               + 0.45 * skill
               + 0.03 * COALESCE(p.education_level + 0, 3)
               - IF(gp.game_id = 3, 0.004 * GREATEST(0, TIMESTAMPDIFF(YEAR, p.birthday, '2026-11-01') - 30), 0)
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
    JOIN (SELECT player_id, birthday, education_level, MOD(player_id * 53, 100) / 100 AS skill FROM player) p
        ON p.player_id = se.player_id
    LEFT JOIN check_in ci ON ci.session_id = se.session_id
    LEFT JOIN demo_session ds ON ds.session_id = se.session_id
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
           l.level_number <= ps.score AS passed,
           IF(ps.game_id = 4 AND l.level_number <= ps.score
                  AND MOD(ps.play_id DIV 10 + l.level_number * 7, 3) = 0, 1, 0) AS drift_mistake
    FROM play_score ps
    JOIN level l ON l.game_id = ps.game_id AND l.level_number <= ps.score + 1
    JOIN level_setting time_limit ON time_limit.level_id = l.level_id AND time_limit.setting_type_id = 2
    LEFT JOIN level_setting max_errors ON max_errors.level_id = l.level_id AND max_errors.setting_type_id = 4
    LEFT JOIN level_setting trial_count ON trial_count.level_id = l.level_id AND trial_count.setting_type_id = 5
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
       de.started_at + INTERVAL (de.level_number * 20) SECOND,
       de.passed,
       CASE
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
           WHEN de.passed THEN MOD(de.play_id DIV 10 + de.level_number * 5, de.max_errors + 1)
           ELSE de.max_errors + 1 + MOD(de.play_id, 2)
       END
FROM drift_errors de;

-- =====================================================================

-- Lookalikes mock plays. Set-based and repeatable: every draw is
-- CRC32(CONCAT_WS(':', tag, ids...)) / 4294967296, a number in [0, 1).
--   * Plays: sessions with MOD(session_id + player_id, 2) = 0, at most the first
--     4 per player, plus ada_lovelace's two sessions (1: rested check-in, 2: under
--     6 hours of sleep). play_id = 1000000 + session_id, started 50 minutes into
--     its session; the session's ended_at is extended to cover the play.
--   * Streams: the 10 level streams from stream.js buildLevel at runSeed
--     20261201, the same for every play (the Jest test in
--     frontend/src/games/lookalikes regenerates them and compares).
--   * Answers: frontend/src/games/lookalikes/responseModel.json (v0.2; its
--     "formula" field is authoritative). The numbers below are copied from it:
--       timeout first, p = 0.004 + 0.0001 * max(0, age - 20), rt NULL
--       lure:   p(lookalike) = clamp(0.90 + binOffset[bin]
--                 + ageMultByBin[bin] * (-0.008 * max(0, age - 22) - 0.002 * max(0, age - 60))
--                 + 0.15 * (skill - 0.5) - 0.006 * max(0, lag - 5) + 0.02 * ln(play number)
--                 - 0.05 * [slept < 6h] - 0.01 * (stress - 3) + 0.02 * [exercised], 0.02, 0.98)
--                 binOffset 1..5 = -0.24, -0.09, 0, 0.05, 0.08; ageMultByBin 1..5 = 1, 0.8, 0.6, 0.4, 0.2;
--                 otherwise 85% seen, 15% new
--       repeat: p(seen) = clamp(0.985 - 0.003 * max(0, lag - 3) + 0.04 * (skill - 0.5), 0.5, 0.995);
--                 otherwise 70% lookalike, 30% new
--       new:    1% seen, 2% lookalike, else new
--       rt = 650 + 6 * (age - 20) + 300 * u ms
--     lag = trial_number - ref_trial - 1; a missing check-in contributes 0.
--     Skill is a stable per-player draw, normal with mean 0.5 and sd 0.18 clamped
--     to 0-1 (Box-Muller from two CRC32 draws).
--   * Attempts: error_count = incorrect trials; passed = error_count <= max_errors.
--     A play attempts levels 1 up to and including its first failed level, each
--     played to the end. Every play is finished.
--   * Scratch tables (la_seed_*) are dropped at the end.
-- ============================================================================

DROP TABLE IF EXISTS la_seed_trial, la_seed_level, la_seed_play, la_seed_template;

CREATE TABLE la_seed_template (
    level_number TINYINT     NOT NULL,
    trial_number SMALLINT    NOT NULL,
    trial_type   VARCHAR(20) NOT NULL,
    ref_trial    SMALLINT    NULL,
    similarity   TINYINT     NULL,
    stimulus     VARCHAR(50) NOT NULL,
    PRIMARY KEY (level_number, trial_number)
);

-- Rows: (level_number, trial_number, trial_type, ref_trial, similarity, stimulus)
INSERT INTO la_seed_template (level_number, trial_number, trial_type, ref_trial, similarity, stimulus) VALUES
-- BEGIN Lookalikes stream templates (buildLevel at runSeed 20261201, see seedTemplates() in stream.js)
(1, 1, 'new', NULL, NULL, '1-13141201110414100'),
(1, 2, 'new', NULL, NULL, '1-53000412030200041'),
(1, 3, 'new', NULL, NULL, '1-11130012131204130'),
(1, 4, 'lure', 1, 5, '1-13111504110414100'),
(1, 5, 'new', NULL, NULL, '1-52030014130003001'),
(1, 6, 'repeat', 2, NULL, '1-53000412030200041'),
(1, 7, 'new', NULL, NULL, '1-50040215041014011'),
(1, 8, 'new', NULL, NULL, '1-51100402121111040'),
(1, 9, 'repeat', 3, NULL, '1-11130012131204130'),
(1, 10, 'new', NULL, NULL, '1-10120314100311131'),
(1, 11, 'new', NULL, NULL, '1-21100311130111020'),
(1, 12, 'new', NULL, NULL, '1-23021500110513030'),
(1, 13, 'lure', 7, 5, '1-50040115021414011'),
(1, 14, 'lure', 8, 5, '1-53100402101111010'),
(1, 15, 'lure', 10, 5, '1-12120314140211131'),
(1, 16, 'repeat', 11, NULL, '1-21100311130111020'),
(1, 17, 'new', NULL, NULL, '1-13020114001510011'),
(1, 18, 'repeat', 12, NULL, '1-23021500110513030'),
(1, 19, 'new', NULL, NULL, '1-50040313131401131'),
(1, 20, 'new', NULL, NULL, '1-10040012111511001'),
(2, 1, 'new', NULL, NULL, '1-12140314121304040'),
(2, 2, 'new', NULL, NULL, '1-42011514041004041'),
(2, 3, 'new', NULL, NULL, '1-43021513100003141'),
(2, 4, 'repeat', 1, NULL, '1-12140314121304040'),
(2, 5, 'new', NULL, NULL, '1-41110000021203021'),
(2, 6, 'new', NULL, NULL, '1-40101511041113130'),
(2, 7, 'lure', 3, 4, '1-43021013100003101'),
(2, 8, 'new', NULL, NULL, '1-13120402010314040'),
(2, 9, 'new', NULL, NULL, '1-70101113141312040'),
(2, 10, 'new', NULL, NULL, '1-71100304101201111'),
(2, 11, 'lure', 6, 4, '1-40101514041313130'),
(2, 12, 'repeat', 5, NULL, '1-41110000021203021'),
(2, 13, 'new', NULL, NULL, '1-71010104111211020'),
(2, 14, 'lure', 8, 5, '1-13120502020313040'),
(2, 15, 'lure', 10, 5, '1-71100504141202111'),
(2, 16, 'repeat', 9, NULL, '1-70101113141312040'),
(2, 17, 'new', NULL, NULL, '1-73120310111214041'),
(2, 18, 'new', NULL, NULL, '1-11001200101213110'),
(2, 19, 'repeat', 13, NULL, '1-71010104111211020'),
(2, 20, 'new', NULL, NULL, '1-11140204111000010'),
(3, 1, 'new', NULL, NULL, '1-62120315041202030'),
(3, 2, 'new', NULL, NULL, '1-10030500000401100'),
(3, 3, 'new', NULL, NULL, '1-23020213141514010'),
(3, 4, 'new', NULL, NULL, '1-60010002000010130'),
(3, 5, 'repeat', 1, NULL, '1-62120315041202030'),
(3, 6, 'new', NULL, NULL, '1-20130000020204021'),
(3, 7, 'new', NULL, NULL, '1-01141301020311101'),
(3, 8, 'lure', 2, 4, '1-10010500000401120'),
(3, 9, 'new', NULL, NULL, '1-00121412031003120'),
(3, 10, 'lure', 3, 4, '1-23020013141512010'),
(3, 11, 'new', NULL, NULL, '1-00120201121413010'),
(3, 12, 'new', NULL, NULL, '1-10100404131410130'),
(3, 13, 'repeat', 4, NULL, '1-60010002000010130'),
(3, 14, 'lure', 6, 4, '1-20130001020304021'),
(3, 15, 'lure', 9, 4, '1-02121413031003120'),
(3, 16, 'repeat', 7, NULL, '1-01141301020311101'),
(3, 17, 'new', NULL, NULL, '1-10111103011110021'),
(3, 18, 'new', NULL, NULL, '1-61100113101404140'),
(3, 19, 'lure', 11, 4, '1-00120201121014010'),
(3, 20, 'new', NULL, NULL, '1-13101500041200131'),
(3, 21, 'repeat', 12, NULL, '1-10100404131410130'),
(3, 22, 'new', NULL, NULL, '1-20041010031002031'),
(4, 1, 'new', NULL, NULL, '1-03141412000414140'),
(4, 2, 'new', NULL, NULL, '1-12121002121002111'),
(4, 3, 'new', NULL, NULL, '1-40131202130312031'),
(4, 4, 'new', NULL, NULL, '1-30041515121011031'),
(4, 5, 'lure', 1, 3, '1-03141411000414140'),
(4, 6, 'new', NULL, NULL, '1-11010101010001020'),
(4, 7, 'repeat', 2, NULL, '1-12121002121002111'),
(4, 8, 'new', NULL, NULL, '1-32131010101113001'),
(4, 9, 'new', NULL, NULL, '1-32011204041210021'),
(4, 10, 'new', NULL, NULL, '1-31000101011302130'),
(4, 11, 'repeat', 3, NULL, '1-40131202130312031'),
(4, 12, 'lure', 4, 4, '1-32041515121011021'),
(4, 13, 'lure', 8, 3, '1-32101010101113001'),
(4, 14, 'new', NULL, NULL, '1-41141414110404030'),
(4, 15, 'lure', 6, 4, '1-11010005010001020'),
(4, 16, 'repeat', 10, NULL, '1-31000101011302130'),
(4, 17, 'new', NULL, NULL, '1-43030501040402041'),
(4, 18, 'new', NULL, NULL, '1-11120003120403020'),
(4, 19, 'repeat', 9, NULL, '1-32011204041210021'),
(4, 20, 'new', NULL, NULL, '1-11040112000410040'),
(4, 21, 'lure', 14, 4, '1-41141514130404030'),
(4, 22, 'new', NULL, NULL, '1-12130305101311121'),
(5, 1, 'new', NULL, NULL, '1-41031411000102131'),
(5, 2, 'new', NULL, NULL, '1-23000012020311140'),
(5, 3, 'new', NULL, NULL, '1-71121215040000110'),
(5, 4, 'new', NULL, NULL, '1-60121012001512101'),
(5, 5, 'new', NULL, NULL, '1-73141113030110120'),
(5, 6, 'lure', 1, 3, '1-41031414000102131'),
(5, 7, 'new', NULL, NULL, '1-71031311120500121'),
(5, 8, 'repeat', 3, NULL, '1-71121215040000110'),
(5, 9, 'repeat', 2, NULL, '1-23000012020311140'),
(5, 10, 'lure', 5, 3, '1-72141113030110120'),
(5, 11, 'new', NULL, NULL, '1-43140111101202111'),
(5, 12, 'new', NULL, NULL, '1-60131212100303121'),
(5, 13, 'repeat', 4, NULL, '1-60121012001512101'),
(5, 14, 'new', NULL, NULL, '1-40030510130001101'),
(5, 15, 'repeat', 7, NULL, '1-71031311120500121'),
(5, 16, 'new', NULL, NULL, '1-61100314141301030'),
(5, 17, 'lure', 12, 3, '1-60131312100303121'),
(5, 18, 'lure', 11, 3, '1-43140114101202111'),
(5, 19, 'new', NULL, NULL, '1-23001410110411000'),
(5, 20, 'repeat', 14, NULL, '1-40030510130001101'),
(5, 21, 'lure', 16, 3, '1-61100315141301030'),
(5, 22, 'new', NULL, NULL, '1-42000103120002140'),
(5, 23, 'new', NULL, NULL, '1-21011201121301040'),
(5, 24, 'new', NULL, NULL, '1-73120303040001000'),
(6, 1, 'new', NULL, NULL, '1-03040414001211021'),
(6, 2, 'new', NULL, NULL, '1-72040005111413101'),
(6, 3, 'new', NULL, NULL, '1-61110000101504010'),
(6, 4, 'new', NULL, NULL, '1-23121003000304100'),
(6, 5, 'new', NULL, NULL, '1-02141311140114100'),
(6, 6, 'lure', 1, 2, '1-03040414001212021'),
(6, 7, 'repeat', 2, NULL, '1-72040005111413101'),
(6, 8, 'new', NULL, NULL, '1-21110413040511020'),
(6, 9, 'new', NULL, NULL, '1-20121002040014030'),
(6, 10, 'new', NULL, NULL, '1-63101303120501141'),
(6, 11, 'repeat', 3, NULL, '1-61110000101504010'),
(6, 12, 'new', NULL, NULL, '1-61110315030112020'),
(6, 13, 'new', NULL, NULL, '1-73000212011201020'),
(6, 14, 'lure', 8, 2, '1-21110413040511040'),
(6, 15, 'repeat', 5, NULL, '1-02141311140114100'),
(6, 16, 'lure', 4, 3, '1-23141003000304100'),
(6, 17, 'new', NULL, NULL, '1-72110512010103121'),
(6, 18, 'repeat', 9, NULL, '1-20121002040014030'),
(6, 19, 'new', NULL, NULL, '1-73030013140512121'),
(6, 20, 'lure', 13, 3, '1-72000212011201020'),
(6, 21, 'repeat', 10, NULL, '1-63101303120501141'),
(6, 22, 'new', NULL, NULL, '1-03121003031412110'),
(6, 23, 'lure', 12, 2, '1-61110315030412020'),
(6, 24, 'new', NULL, NULL, '1-60100401130503110'),
(7, 1, 'new', NULL, NULL, '1-72110304020301041'),
(7, 2, 'new', NULL, NULL, '1-02010115021201141'),
(7, 3, 'new', NULL, NULL, '1-22141210140503101'),
(7, 4, 'new', NULL, NULL, '1-73010215030113130'),
(7, 5, 'new', NULL, NULL, '1-01130014001013101'),
(7, 6, 'new', NULL, NULL, '1-71140013120514041'),
(7, 7, 'lure', 1, 2, '1-72110304020302041'),
(7, 8, 'repeat', 2, NULL, '1-02010115021201141'),
(7, 9, 'new', NULL, NULL, '1-02140015031310030'),
(7, 10, 'repeat', 3, NULL, '1-22141210140503101'),
(7, 11, 'new', NULL, NULL, '1-72031212130012030'),
(7, 12, 'lure', 4, 2, '1-73010215030413130'),
(7, 13, 'new', NULL, NULL, '1-22140401041303041'),
(7, 14, 'new', NULL, NULL, '1-72131403010010001'),
(7, 15, 'lure', 6, 2, '1-71140013120511041'),
(7, 16, 'new', NULL, NULL, '1-23041104010311141'),
(7, 17, 'lure', 5, 2, '1-01130014001513101'),
(7, 18, 'lure', 9, 2, '1-02140015031310000'),
(7, 19, 'new', NULL, NULL, '1-02111410040513131'),
(7, 20, 'repeat', 13, NULL, '1-22140401041303041'),
(7, 21, 'lure', 11, 2, '1-72031212130012040'),
(7, 22, 'repeat', 16, NULL, '1-23041104010311141'),
(7, 23, 'new', NULL, NULL, '1-02000012011003021'),
(7, 24, 'new', NULL, NULL, '1-72041314001210121'),
(7, 25, 'repeat', 14, NULL, '1-72131403010010001'),
(7, 26, 'new', NULL, NULL, '1-20040313121401030'),
(8, 1, 'new', NULL, NULL, '1-73001415041313110'),
(8, 2, 'new', NULL, NULL, '1-30100004041511131'),
(8, 3, 'new', NULL, NULL, '1-10121511021001100'),
(8, 4, 'new', NULL, NULL, '1-70040414011104040'),
(8, 5, 'new', NULL, NULL, '1-32101115140304121'),
(8, 6, 'new', NULL, NULL, '1-13141415020003031'),
(8, 7, 'new', NULL, NULL, '1-70141402020214000'),
(8, 8, 'lure', 1, 1, '1-73001415141313110'),
(8, 9, 'repeat', 2, NULL, '1-30100004041511131'),
(8, 10, 'new', NULL, NULL, '1-30121312011000140'),
(8, 11, 'lure', 4, 1, '1-70040404011104040'),
(8, 12, 'new', NULL, NULL, '1-13041104131203021'),
(8, 13, 'new', NULL, NULL, '1-13111215040004041'),
(8, 14, 'repeat', 6, NULL, '1-13141415020003031'),
(8, 15, 'new', NULL, NULL, '1-31140302111504040'),
(8, 16, 'repeat', 3, NULL, '1-10121511021001100'),
(8, 17, 'repeat', 5, NULL, '1-32101115140304121'),
(8, 18, 'lure', 7, 2, '1-70141402020014000'),
(8, 19, 'lure', 12, 2, '1-13041104131303021'),
(8, 20, 'lure', 10, 2, '1-30121312011000110'),
(8, 21, 'new', NULL, NULL, '1-72111500120510011'),
(8, 22, 'new', NULL, NULL, '1-31141014111102100'),
(8, 23, 'new', NULL, NULL, '1-13040513121111110'),
(8, 24, 'lure', 15, 1, '1-31140302111514040'),
(8, 25, 'repeat', 13, NULL, '1-13111215040004041'),
(8, 26, 'new', NULL, NULL, '1-32040200130114030'),
(9, 1, 'new', NULL, NULL, '1-40121214100300110'),
(9, 2, 'new', NULL, NULL, '1-60141403031113020'),
(9, 3, 'new', NULL, NULL, '1-43020505010202021'),
(9, 4, 'new', NULL, NULL, '1-63110103130510101'),
(9, 5, 'new', NULL, NULL, '1-42041402040301110'),
(9, 6, 'new', NULL, NULL, '1-60010411141110121'),
(9, 7, 'new', NULL, NULL, '1-62031404101202101'),
(9, 8, 'lure', 1, 1, '1-40121214100300111'),
(9, 9, 'repeat', 2, NULL, '1-60141403031113020'),
(9, 10, 'new', NULL, NULL, '1-62040513030512111'),
(9, 11, 'new', NULL, NULL, '1-42000403031403111'),
(9, 12, 'new', NULL, NULL, '1-60030301111504011'),
(9, 13, 'repeat', 4, NULL, '1-63110103130510101'),
(9, 14, 'lure', 6, 2, '1-60010411141510121'),
(9, 15, 'lure', 3, 1, '1-43020505010202121'),
(9, 16, 'new', NULL, NULL, '1-40141502141501021'),
(9, 17, 'lure', 10, 1, '1-62040513030512110'),
(9, 18, 'new', NULL, NULL, '1-42131302140014010'),
(9, 19, 'repeat', 5, NULL, '1-42041402040301110'),
(9, 20, 'repeat', 7, NULL, '1-62031404101202101'),
(9, 21, 'lure', 11, 2, '1-42000403031403131'),
(9, 22, 'lure', 12, 1, '1-60030301111514011'),
(9, 23, 'new', NULL, NULL, '1-42141001000513001'),
(9, 24, 'new', NULL, NULL, '1-62131203040214140'),
(9, 25, 'repeat', 18, NULL, '1-42131302140014010'),
(9, 26, 'new', NULL, NULL, '1-60111500001513021'),
(9, 27, 'repeat', 16, NULL, '1-40141502141501021'),
(9, 28, 'new', NULL, NULL, '1-43131315130102110'),
(10, 1, 'new', NULL, NULL, '1-41141112121411110'),
(10, 2, 'new', NULL, NULL, '1-00101211040503111'),
(10, 3, 'new', NULL, NULL, '1-42000515121314001'),
(10, 4, 'new', NULL, NULL, '1-01101005120514041'),
(10, 5, 'new', NULL, NULL, '1-41030312040211030'),
(10, 6, 'new', NULL, NULL, '1-01110404030512140'),
(10, 7, 'new', NULL, NULL, '1-40121003021413031'),
(10, 8, 'new', NULL, NULL, '1-43000011121311041'),
(10, 9, 'lure', 1, 1, '1-41141112120411110'),
(10, 10, 'repeat', 2, NULL, '1-00101211040503111'),
(10, 11, 'new', NULL, NULL, '1-41021314031313120'),
(10, 12, 'lure', 4, 1, '1-01101005121514041'),
(10, 13, 'repeat', 5, NULL, '1-41030312040211030'),
(10, 14, 'new', NULL, NULL, '1-00110213140214041'),
(10, 15, 'lure', 7, 1, '1-40121003121413031'),
(10, 16, 'new', NULL, NULL, '1-42031515031212130'),
(10, 17, 'repeat', 3, NULL, '1-42000515121314001'),
(10, 18, 'new', NULL, NULL, '1-00031112110504041'),
(10, 19, 'repeat', 6, NULL, '1-01110404030512140'),
(10, 20, 'repeat', 8, NULL, '1-43000011121311041'),
(10, 21, 'lure', 11, 1, '1-41021314031303120'),
(10, 22, 'repeat', 14, NULL, '1-00110213140214041'),
(10, 23, 'new', NULL, NULL, '1-41030215010213100'),
(10, 24, 'new', NULL, NULL, '1-00000300000514140'),
(10, 25, 'lure', 16, 1, '1-42031515031212030'),
(10, 26, 'new', NULL, NULL, '1-41000011140003100'),
(10, 27, 'lure', 18, 1, '1-00031102110504041'),
(10, 28, 'new', NULL, NULL, '1-43130100000314100');
-- END Lookalikes stream templates

CREATE TABLE la_seed_play (
    play_id     INT          NOT NULL PRIMARY KEY,
    session_id  INT          NOT NULL,
    player_id   INT          NOT NULL,
    started_at  DATETIME     NOT NULL,
    play_number TINYINT      NOT NULL,   -- 1 = the player's first Lookalikes play
    age         SMALLINT     NOT NULL,
    skill       DOUBLE       NOT NULL,
    slept       DECIMAL(3,1) NULL,       -- the session's check-in, NULL when it has none
    stress      TINYINT      NULL,
    exercised   BOOL         NULL,
    last_level  TINYINT      NULL        -- the last level attempted
);

CREATE TABLE la_seed_level (
    play_id      INT         NOT NULL,
    level_number TINYINT     NOT NULL,
    started_at   DATETIME(3) NOT NULL,
    passed       BOOL        NOT NULL,
    duration_ms  INT         NOT NULL,
    error_count  INT         NOT NULL,
    PRIMARY KEY (play_id, level_number)
);

CREATE TABLE la_seed_trial (
    play_id      INT         NOT NULL,
    level_number TINYINT     NOT NULL,
    trial_number SMALLINT    NOT NULL,
    trial_type   VARCHAR(20) NOT NULL,
    stimulus     VARCHAR(50) NOT NULL,
    ref_trial    SMALLINT    NULL,
    similarity   TINYINT     NULL,
    response     VARCHAR(20) NULL,
    correct      BOOL        NOT NULL,
    onset_ms     INT         NOT NULL,
    rt_ms        INT         NULL,
    input        VARCHAR(10) NULL,
    time_limit   INT         NOT NULL,
    PRIMARY KEY (play_id, level_number, trial_number)
);

INSERT INTO la_seed_play (play_id, session_id, player_id, started_at, play_number, age, skill, slept, stress, exercised)
SELECT 1000000 + s.session_id, s.session_id, s.player_id, s.started_at + INTERVAL 50 MINUTE, s.play_number,
       TIMESTAMPDIFF(YEAR, p.birthday, DATE(s.started_at)),
       LEAST(1, GREATEST(0, 0.5 + 0.18
           * SQRT(-2 * LN((CRC32(CONCAT_WS(':', 'la-skill-a', s.player_id)) + 0.5) / 4294967296))
           * COS(2 * PI() * CRC32(CONCAT_WS(':', 'la-skill-b', s.player_id)) / 4294967296))),
       ci.hours_slept, ci.stress_level, ci.exercised_today
FROM (
    SELECT se.session_id, se.player_id, se.started_at,
           ROW_NUMBER() OVER (PARTITION BY se.player_id ORDER BY se.started_at, se.session_id) AS play_number
    FROM session se
    JOIN player pl ON pl.player_id = se.player_id
    WHERE (se.session_id > 10000 AND MOD(se.session_id + se.player_id, 2) = 0)
       OR (pl.username = 'ada_lovelace' AND se.session_id IN (1, 2))
) s
JOIN player p ON p.player_id = s.player_id
LEFT JOIN check_in ci ON ci.session_id = s.session_id
WHERE s.play_number <= 4;

-- Every trial of all 10 levels for every play; levels after a play's first
-- failed one are deleted below. Layers: draws -> chosen (the chance of the right
-- answer) -> answered (the response) -> timed (rt, correct) -> spent (time on
-- the creature) -> the insert, which adds each trial's onset (the sum of the
-- earlier ones' spent time).
INSERT INTO la_seed_trial (play_id, level_number, trial_number, trial_type, stimulus, ref_trial, similarity,
                           response, correct, onset_ms, rt_ms, input, time_limit)
WITH draws AS (
    SELECT p.play_id, p.player_id, p.age, p.skill, p.play_number,
           COALESCE(p.slept < 6, 0)  AS short_sleep,
           COALESCE(p.stress - 3, 0) AS stress_off,
           COALESCE(p.exercised, 0)  AS exercised,
           t.level_number, t.trial_number, t.trial_type, t.stimulus, t.ref_trial, t.similarity,
           t.trial_number - t.ref_trial - 1 AS lag_n,
           tl.setting_value AS time_limit,
           CRC32(CONCAT_WS(':', 'la-timeout', p.play_id, t.level_number, t.trial_number)) / 4294967296 AS u_timeout,
           CRC32(CONCAT_WS(':', 'la-answer',  p.play_id, t.level_number, t.trial_number)) / 4294967296 AS u_answer,
           CRC32(CONCAT_WS(':', 'la-other',   p.play_id, t.level_number, t.trial_number)) / 4294967296 AS u_other,
           CRC32(CONCAT_WS(':', 'la-rt',      p.play_id, t.level_number, t.trial_number)) / 4294967296 AS u_rt,
           CRC32(CONCAT_WS(':', 'la-review',  p.play_id, t.level_number, t.trial_number)) / 4294967296 AS u_review
    FROM la_seed_play p
    CROSS JOIN la_seed_template t
    JOIN level_setting tl ON tl.level_id = 500 + t.level_number AND tl.setting_type_id = 2
),
chosen AS (
    SELECT d.*,
           CASE d.trial_type
               WHEN 'lure' THEN LEAST(0.98, GREATEST(0.02,
                   0.90
                   + CASE d.similarity WHEN 1 THEN -0.24 WHEN 2 THEN -0.09 WHEN 3 THEN 0 WHEN 4 THEN 0.05 ELSE 0.08 END
                   + CASE d.similarity WHEN 1 THEN 1.0 WHEN 2 THEN 0.8 WHEN 3 THEN 0.6 WHEN 4 THEN 0.4 ELSE 0.2 END
                     * (-0.008 * GREATEST(0, d.age - 22) - 0.002 * GREATEST(0, d.age - 60))
                   + 0.15 * (d.skill - 0.5)
                   - 0.006 * GREATEST(0, d.lag_n - 5)
                   + 0.02 * LN(d.play_number)
                   - 0.05 * d.short_sleep
                   - 0.01 * d.stress_off
                   + 0.02 * d.exercised))
               WHEN 'repeat' THEN LEAST(0.995, GREATEST(0.5,
                   0.985 - 0.003 * GREATEST(0, d.lag_n - 3) + 0.04 * (d.skill - 0.5)))
           END AS p_right
    FROM draws d
),
answered AS (
    SELECT c.*,
           CASE
               WHEN c.u_timeout < 0.004 + 0.0001 * GREATEST(0, c.age - 20) THEN NULL
               WHEN c.trial_type = 'lure'
                   THEN CASE WHEN c.u_answer < c.p_right THEN 'lookalike' WHEN c.u_other < 0.85 THEN 'seen' ELSE 'new' END
               WHEN c.trial_type = 'repeat'
                   THEN CASE WHEN c.u_answer < c.p_right THEN 'seen' WHEN c.u_other < 0.70 THEN 'lookalike' ELSE 'new' END
               ELSE CASE WHEN c.u_answer < 0.01 THEN 'seen' WHEN c.u_answer < 0.03 THEN 'lookalike' ELSE 'new' END
           END AS response
    FROM chosen c
),
timed AS (
    SELECT a.*,
           IF(a.response IS NULL, NULL, ROUND(650 + 6 * (a.age - 20) + 300 * a.u_rt)) AS rt_ms,
           (a.response <=> CASE a.trial_type WHEN 'lure' THEN 'lookalike' WHEN 'repeat' THEN 'seen' ELSE 'new' END) AS correct
    FROM answered a
),
spent AS (
    -- ms from this creature's onset to the next one: a correct answer stays up
    -- for at least 1000 ms, then a 250 ms stamp-and-gap; a slip waits on the
    -- review card for 2-4 s.
    SELECT m.*,
           IF(m.correct,
              GREATEST(m.rt_ms + 250, 1000) + 250,
              IF(m.response IS NULL, m.time_limit, m.rt_ms) + 2000 + ROUND(2000 * m.u_review) + 250) AS cycle_ms
    FROM timed m
)
SELECT x.play_id, x.level_number, x.trial_number, x.trial_type, x.stimulus, x.ref_trial, x.similarity,
       x.response, x.correct,
       COALESCE(SUM(x.cycle_ms) OVER (PARTITION BY x.play_id, x.level_number ORDER BY x.trial_number
                                      ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0),
       x.rt_ms,
       IF(x.response IS NULL, NULL, ELT(1 + MOD(x.player_id, 4), 'key', 'key', 'click', 'tap')),
       x.time_limit
FROM spent x;

-- One row per play and level: errors are the incorrect trials, the duration is
-- the answering time with each timeout counted as the full window. Each level
-- starts 150 s after the previous one.
INSERT INTO la_seed_level (play_id, level_number, started_at, passed, duration_ms, error_count)
SELECT t.play_id, t.level_number,
       p.started_at + INTERVAL (t.level_number * 150) SECOND
                    + INTERVAL (MOD(t.play_id * 37 + t.level_number * 11, 1000) * 1000) MICROSECOND,
       SUM(NOT t.correct) <= ms.setting_value,
       SUM(IF(t.response IS NULL, t.time_limit, t.rt_ms)),
       SUM(NOT t.correct)
FROM la_seed_trial t
JOIN la_seed_play p ON p.play_id = t.play_id
JOIN level_setting ms ON ms.level_id = 500 + t.level_number AND ms.setting_type_id = 4
GROUP BY t.play_id, t.level_number, p.started_at, ms.setting_value;

-- Keep levels up to and including the first failed one (all 10 if none failed).
UPDATE la_seed_play p
SET p.last_level = COALESCE((SELECT MIN(l.level_number) FROM la_seed_level l
                             WHERE l.play_id = p.play_id AND NOT l.passed), 10);

DELETE t FROM la_seed_trial t
JOIN la_seed_play p ON p.play_id = t.play_id
WHERE t.level_number > p.last_level;

DELETE l FROM la_seed_level l
JOIN la_seed_play p ON p.play_id = l.play_id
WHERE l.level_number > p.last_level;

INSERT INTO game_play (play_id, session_id, game_id, started_at, finished_at)
SELECT p.play_id, p.session_id, 50, p.started_at, p.started_at + INTERVAL (p.last_level * 150 + 120) SECOND
FROM la_seed_play p;

-- A session ends a minute after its Lookalikes play does (it was 35 minutes long
-- before, and the play starts 50 minutes in).
UPDATE session se
JOIN game_play gp ON gp.session_id = se.session_id AND gp.game_id = 50
SET se.ended_at = GREATEST(COALESCE(se.ended_at, gp.finished_at), gp.finished_at + INTERVAL 1 MINUTE);

INSERT INTO level_attempt (play_id, level_id, started_at, passed, duration_ms, error_count)
SELECT l.play_id, 500 + l.level_number, l.started_at, l.passed, l.duration_ms, l.error_count
FROM la_seed_level l
ORDER BY l.play_id, l.level_number;

INSERT INTO trial (attempt_id, trial_number, trial_type, stimulus, ref_trial, similarity, response, correct,
                   onset_ms, rt_ms, input)
SELECT la.attempt_id, t.trial_number, t.trial_type, t.stimulus, t.ref_trial, t.similarity, t.response, t.correct,
       t.onset_ms, t.rt_ms, t.input
FROM la_seed_trial t
JOIN level_attempt la ON la.play_id = t.play_id AND la.level_id = 500 + t.level_number
ORDER BY la.attempt_id, t.trial_number;

DROP TABLE la_seed_trial, la_seed_level, la_seed_play, la_seed_template;
DROP TEMPORARY TABLE demo_session;
