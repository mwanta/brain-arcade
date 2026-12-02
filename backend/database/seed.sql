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

DROP TEMPORARY TABLE demo_session;
