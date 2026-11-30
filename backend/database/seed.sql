USE brain_arcade;

-- ---- players ----------------------------------------------------------------
INSERT INTO player (username, birthday, gender, occupation, education_level) VALUES
    ('ada_lovelace',  '1995-12-10', 'female',            'technology', 'master'),
    ('alan_turing',   '1992-06-23', 'male',              'education',  'doctorate'),
    ('grace_hopper',  '1990-12-09', 'female',            'technology', 'doctorate'),
    ('sam_rivera',    '2001-03-15', 'non_binary',        'student',    'some_college'),
    ('casual_player', '2006-05-10', 'prefer_not_to_say', NULL,         NULL);

-- ---- game catalog -----------------------------------------------------------
INSERT INTO cognitive_domain (domain_id, name, description) VALUES
    (1, 'memory',                'Holding and recalling information over short periods.'),
    (2, 'attention',             'Staying focused on relevant items while ignoring distractions.'),
    (3, 'processing_speed',      'How quickly simple tasks are completed accurately.'),
    (4, 'cognitive_flexibility', 'Switching between rules or tasks quickly and accurately.'),
    (5, 'logical_reasoning',     'Finding the rules behind patterns and applying them to new problems.');

INSERT INTO game (game_id, domain_id, name, instructions) VALUES
    (1, 1, 'Sequence Recall', 'Watch the tiles light up, then tap them back in the same order.'),
    (2, 2, 'Odd One Out',     'Tap the single shape that differs from the rest before time runs out.'),
    (3, 3, 'Quick Match',     'Remember the first symbol. For each new symbol, press right for Same or left for Different compared with the immediately previous symbol. Complete every comparison within the per-symbol time limit and stay within the error allowance to pass. Wrong answers and timeouts each count as one error.'),
    (4, 4, 'Drift',           'Follow the cars. If a red car is driving, tap the arrow for the way it is moving. If a blue car is drifting, with tire smoke and skid marks, tap the arrow for the way it is facing. Ignore the grey cars, they are only there to distract you.'),
    (5, 5, 'Missing Piece',   'Each puzzle is a 3 x 3 grid of shapes with one piece missing. Every row follows the same hidden rules, for example a shape growing along the row or each row using the same three shapes. Work out the rules and pick the piece that completes the grid before time runs out. Wrong answers and timeouts each count as one error; stay within the error allowance to pass the level.');

INSERT INTO setting_type (setting_type_id, name, unit, description) VALUES
    (1,  'sequence_length',     'items',  'Number of items the player must remember.'),
    (2,  'time_limit',          'ms',     'Time allowed for each answer (a comparison, round or puzzle, depending on the game); running out counts as an error.'),
    (3,  'grid_size',           'cells',  'Number of cells on the board.'),
    (4,  'max_errors',          'errors', 'Most errors (wrong answers and timeouts) allowed while still passing a level; games that give lives instead leave it out.'),
    (5,  'trial_count',         'trials', 'Number of trials in a level, such as comparisons or puzzles.'),
    (6,  'switch_probability',  'ratio',  'Chance the cars switch between driving and drifting from one round to the next.'),
    (7,  'car_count',           'cars',   'Cars to follow on the road at once.'),
    (8,  'move_speed',          'px/s',   'How fast the cars move across the screen.'),
    (9,  'conflict_ratio',      'ratio',  'Share of rounds where the cars'' facing and movement directions differ.'),
    (10, 'distractor_count',    'cars',   'Grey cars that drive straight the opposite way to the cars to follow, as distractions; 0 for none.'),
    (11, 'rule_count',          'rules',  'Hidden rules each puzzle follows, one per changing feature (shape, size, count, ...).'),
    (12, 'rule_kinds',          'kinds',  'Kinds of rule that can appear: 1 progression only, 2 adds distribution of three, 3 adds arithmetic.'),
    (13, 'option_count',        'options', 'Answer choices offered for the missing piece.');

INSERT INTO level (level_id, game_id, level_number) VALUES
    (1, 1, 1), (2, 1, 2), (3, 1, 3),
    (4, 2, 1), (5, 2, 2), (6, 2, 3),
    (7, 3, 1), (8, 3, 2),
    (9, 4, 1),  (10, 4, 2), (11, 4, 3), (12, 4, 4), (13, 4, 5),
    (14, 4, 6), (15, 4, 7), (16, 4, 8), (17, 4, 9), (18, 4, 10),
    (19, 3, 3), (20, 3, 4), (21, 3, 5), (22, 3, 6),
    (23, 3, 7), (24, 3, 8), (25, 3, 9), (26, 3, 10),
    (27, 5, 1), (28, 5, 2), (29, 5, 3), (30, 5, 4), (31, 5, 5),
    (32, 5, 6), (33, 5, 7), (34, 5, 8), (35, 5, 9), (36, 5, 10);

INSERT INTO level_setting (level_id, setting_type_id, setting_value) VALUES
    -- Sequence Recall: longer sequences, no errors allowed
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
    (18, 2, 1800), (18, 6, 0.60), (18, 7, 8), (18, 8, 130), (18, 9, 0.70), (18, 10, 6);

-- Missing Piece settings: tune the game in the level table below (time_limit is per
-- puzzle in ms; trial_count is puzzles per level). CI checks that
-- missing_piece_catalog.sql produces the same catalog.
INSERT INTO level_setting (level_id, setting_type_id, setting_value)
SELECT l.level_id, st.setting_type_id,
       CASE st.name
           WHEN 'time_limit'   THEN c.time_limit
           WHEN 'max_errors'   THEN c.max_errors
           WHEN 'trial_count'  THEN c.trial_count
           WHEN 'rule_count'   THEN c.rule_count
           WHEN 'rule_kinds'   THEN c.rule_kinds
           WHEN 'option_count' THEN c.option_count
       END
FROM (
-- BEGIN Missing Piece level table (keep identical in seed.sql and missing_piece_catalog.sql)
SELECT * FROM (VALUES
    ROW( 1, 20000, 1, 3, 1, 1, 4),
    ROW( 2, 20000, 1, 3, 1, 2, 4),
    ROW( 3, 25000, 1, 3, 2, 1, 8),
    ROW( 4, 30000, 1, 3, 2, 2, 8),
    ROW( 5, 30000, 1, 3, 2, 3, 8),
    ROW( 6, 35000, 1, 3, 3, 1, 8),
    ROW( 7, 40000, 1, 3, 3, 2, 8),
    ROW( 8, 40000, 1, 3, 3, 3, 8),
    ROW( 9, 45000, 1, 3, 4, 2, 8),
    ROW(10, 45000, 1, 3, 4, 3, 8)
) AS t (level_number, time_limit, max_errors, trial_count, rule_count, rule_kinds, option_count)
-- END Missing Piece level table
) c
JOIN level l ON l.game_id = 5 AND l.level_number = c.level_number
JOIN setting_type st
  ON st.name IN ('time_limit', 'max_errors', 'trial_count', 'rule_count', 'rule_kinds', 'option_count');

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

-- Gameplay covers the implemented games: Quick Match (3) and Drift (4) here, and
-- Missing Piece (5) at the end of the file. Sequence Recall and Odd One Out stay
-- in the catalog but have no plays yet.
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

-- ============================================================================
-- Simulated players, so the cohort stats queries have enough data to compare.
-- Arithmetic on the row number (MOD, DIV) stands in for randomness, so every
-- rebuild produces the same data. IDs are derived rather than auto-assigned:
--   player_id  = 100 + i                          (101-180)
--   session_id = player_id * 100 + session number (10101-18008)
--   play_id    = session_id * 10 + game_id
-- Birthdays fall between 1953 and 2008, so no simulated player is in the
-- 90-99 age group that the stats store tests use.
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
    WHERE p.player_id > 100
) planned;

-- About 4 in 5 sessions start with a check-in.
INSERT INTO check_in (session_id, hours_slept, caffeine_drinks, stress_level, exercised_today)
SELECT session_id,
       4.5 + MOD(session_id * 7, 9) * 0.5,
       MOD(session_id * 3, 5),
       1 + MOD(session_id * 11 + session_id DIV 100, 5),
       MOD(session_id + session_id DIV 100, 3) = 0
FROM session
WHERE session_id > 10000 AND MOD(session_id * 7 + session_id DIV 100, 5) <> 0;

-- Quick Match (3) and Drift (4). Most sessions play both; the rest play one of
-- them. Missing Piece (5) is generated further down, after these games' attempts.
INSERT INTO game_play (play_id, session_id, game_id, started_at, finished_at)
SELECT se.session_id * 10 + g.game_id,
       se.session_id,
       g.game_id,
       se.started_at + INTERVAL ((g.game_id - 2) * 12) MINUTE,
       se.started_at + INTERVAL ((g.game_id - 2) * 12 + 10) MINUTE
FROM session se
JOIN game g ON g.game_id IN (3, 4)
WHERE se.session_id > 10000
  AND MOD(se.session_id + g.game_id * (1 + MOD(se.player_id, 3)), 5) <> 0;

-- Each play passes levels 1..score and fails the next one (if there is one).
-- The score comes from a per-player skill plus education, practice (later
-- sessions do better), the check-in (sleep, stress, exercise), a decline with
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
           LEAST(gm.max_level, GREATEST(0, FLOOR((gm.max_level + 1) * (
                 0.15
               + 0.45 * skill
               + 0.03 * COALESCE(p.education_level + 0, 3)
               - IF(gp.game_id = 3, 0.004 * GREATEST(0, TIMESTAMPDIFF(YEAR, p.birthday, '2026-11-01') - 30), 0)
               + 0.03 * MOD(se.session_id, 100)
               + 0.04 * COALESCE(ci.hours_slept - 7, 0)
               - 0.03 * COALESCE(ci.stress_level - 3, 0)
               + 0.03 * COALESCE(ci.exercised_today, 0)
               + (MOD(gp.play_id * 31, 21) - 10) / 100
           )))) AS score
    FROM game_play gp
    JOIN session se ON se.session_id = gp.session_id
    JOIN (SELECT player_id, birthday, education_level, MOD(player_id * 53, 100) / 100 AS skill FROM player) p
        ON p.player_id = se.player_id
    LEFT JOIN check_in ci ON ci.session_id = se.session_id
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

-- ---- Missing Piece (game 5) -------------------------------------------------
-- Generated after the other games so none of their rows or auto-assigned IDs change.
-- Played third (+36 min) in about 2 of 3 sessions, skipping different sessions for
-- each player. (The rule above can't be reused: game_id * (...) is a multiple of 5
-- for game 5, so it would skip session 5 for everyone.) finished_at is set from the
-- attempts below.
INSERT INTO game_play (play_id, session_id, game_id, started_at, finished_at)
SELECT se.session_id * 10 + 5, se.session_id, 5, se.started_at + INTERVAL 36 MINUTE, NULL
FROM session se
WHERE se.session_id > 10000
  AND MOD(MOD(se.session_id, 100) + se.player_id, 3) <> 0;

-- Each play passes levels 1..score and fails the next one (if there is one). The
-- score is built like the other games' scores, with what matters for fluid reasoning:
-- a decline from the mid-20s that steepens after 60, a modest education effect,
-- practice with diminishing returns (the player's nth play of the game), and an
-- ability that is mostly the shared skill plus a part of its own.
-- Seconds per puzzle are about 6-22: longer on harder levels and with age, shorter
-- with education, ability and practice, and at most 90% of time_limit. A passed level
-- has trial_count puzzles and at most max_errors errors. A failed level stops at the
-- error past max_errors; in 1 of 3 the last error is a timeout, which counts as the
-- full time_limit. Each level starts 8 s after the previous one ends.
INSERT INTO level_attempt (play_id, level_id, started_at, passed, duration_ms, error_count)
WITH mp_play AS (
    SELECT gp.play_id, gp.started_at,
           TIMESTAMPDIFF(YEAR, p.birthday, '2026-11-01') AS age,
           COALESCE(p.education_level + 0, 3) AS edu,
           0.6 * MOD(p.player_id * 53, 100) / 100 + 0.4 * MOD(p.player_id * 71, 100) / 100 AS reasoning,
           ROW_NUMBER() OVER (PARTITION BY p.player_id ORDER BY gp.started_at) AS play_number,
           ci.hours_slept, ci.stress_level, ci.exercised_today
    FROM game_play gp
    JOIN session se ON se.session_id = gp.session_id
    JOIN player p   ON p.player_id = se.player_id
    LEFT JOIN check_in ci ON ci.session_id = se.session_id
    WHERE gp.game_id = 5 AND gp.play_id > 100000
),
mp_score AS (
    SELECT mp.*,
           LEAST(gm.max_level, GREATEST(0, FLOOR((gm.max_level + 1) * (
                 0.22
               + 0.45 * mp.reasoning
               + 0.025 * mp.edu
               + 0.06 * LN(mp.play_number)
               - 0.005 * GREATEST(0, mp.age - 25)
               - 0.004 * GREATEST(0, mp.age - 60)
               + 0.04 * COALESCE(mp.hours_slept - 7, 0)
               - 0.03 * COALESCE(mp.stress_level - 3, 0)
               + 0.03 * COALESCE(mp.exercised_today, 0)
               + (MOD(mp.play_id * 37, 21) - 10) / 100
           )))) AS score
    FROM mp_play mp
    CROSS JOIN (SELECT MAX(level_number) AS max_level FROM level WHERE game_id = 5) gm
),
mp_level AS (
    -- One row per level the play attempted, with its settings and a time per puzzle.
    SELECT s.play_id, s.started_at, l.level_id, l.level_number,
           l.level_number <= s.score AS passed,
           time_limit.setting_value AS time_limit,
           COALESCE(max_errors.setting_value, 0) AS max_errors,
           trial_count.setting_value AS trial_count,
           LEAST(0.9 * time_limit.setting_value, 1000 * GREATEST(4,
                 5 + 1.2 * l.level_number
               + 0.12 * GREATEST(0, s.age - 25)
               - 0.6 * (s.edu - 3)
               + 4 * (1 - s.reasoning)
               - 0.8 * LN(s.play_number)
               + MOD(s.play_id * 7 + l.level_number * 13, 9) / 2)) AS puzzle_ms
    FROM mp_score s
    JOIN level l ON l.game_id = 5 AND l.level_number <= s.score + 1
    JOIN level_setting time_limit ON time_limit.level_id = l.level_id AND time_limit.setting_type_id = 2
    JOIN level_setting trial_count ON trial_count.level_id = l.level_id AND trial_count.setting_type_id = 5
    LEFT JOIN level_setting max_errors ON max_errors.level_id = l.level_id AND max_errors.setting_type_id = 4
),
mp_attempt AS (
    -- failed: max_errors + 1 errors in max_errors + 1 to trial_count puzzles
    SELECT play_id, started_at AS play_started_at, level_id, level_number, passed,
           ROUND(IF(passed,
                    trial_count * puzzle_ms,
                    (max_errors + MOD(play_id DIV 10, GREATEST(1, trial_count - max_errors)))
                        * LEAST(time_limit, 1.25 * puzzle_ms)
                    + IF(MOD(play_id DIV 10 + level_number, 3) = 0, time_limit,
                         LEAST(time_limit, 1.25 * puzzle_ms)))) AS duration_ms,
           IF(passed, LEAST(max_errors, MOD(play_id DIV 10 + level_number * 5, 3) = 0),
              max_errors + 1) AS error_count
    FROM mp_level
),
mp_timed AS (
    SELECT a.*,
           COALESCE(SUM(duration_ms) OVER (PARTITION BY play_id ORDER BY level_number
                                           ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) AS earlier_ms
    FROM mp_attempt a
)
SELECT play_id,
       level_id,
       play_started_at + INTERVAL (5 + 8 * (level_number - 1)) SECOND
                       + INTERVAL earlier_ms * 1000 MICROSECOND,
       passed,
       duration_ms,
       error_count
FROM mp_timed;

-- A Missing Piece play finishes 20 s after its last level ends (the summary screen),
-- and its session a minute after that.
UPDATE game_play gp
JOIN (SELECT play_id, MAX(started_at + INTERVAL duration_ms * 1000 MICROSECOND) AS last_end
      FROM level_attempt
      WHERE play_id > 100000 AND MOD(play_id, 10) = 5
      GROUP BY play_id) a ON a.play_id = gp.play_id
SET gp.finished_at = a.last_end + INTERVAL 20 SECOND
WHERE gp.game_id = 5;

UPDATE session se
JOIN game_play gp ON gp.session_id = se.session_id AND gp.game_id = 5
SET se.ended_at = GREATEST(se.ended_at, gp.finished_at + INTERVAL 1 MINUTE)
WHERE se.session_id > 10000;

-- ---- Missing Piece demo plays -----------------------------------------------
-- After the generated data so the auto-assigned check_in_id / attempt_id values above
-- don't move. ada_lovelace plays after her other games in sessions 1 (rested) and 2
-- (tired) and alone in a new session 5; alan_turing plays after Quick Match in session 3.
INSERT INTO session (session_id, player_id, started_at, ended_at) VALUES
    (5, 1, '2026-11-05 18:40:00', '2026-11-05 18:50:00');

INSERT INTO check_in (session_id, hours_slept, caffeine_drinks, stress_level, exercised_today) VALUES
    (5, 7.5, 1, 2, TRUE);

INSERT INTO game_play (play_id, session_id, game_id, started_at, finished_at) VALUES
    (6, 1, 5, '2026-11-01 09:13:00', '2026-11-01 09:17:17'),
    (7, 2, 5, '2026-11-02 21:36:00', '2026-11-02 21:38:42'),
    (8, 3, 5, '2026-11-01 12:16:00', '2026-11-01 12:22:18'),
    (9, 5, 5, '2026-11-05 18:41:00', '2026-11-05 18:45:51');

-- Missing Piece: a level is 3 puzzles. duration_ms is the total answering time (a
-- timeout counts as the level's full time_limit) and error_count its wrong answers and
-- timeouts. A level fails at the second error.
INSERT INTO level_attempt (play_id, level_id, started_at, passed, duration_ms, error_count) VALUES
    -- play 6: rested, passes levels 1-4, misses two of three on level 5 -> score 4
    (6, 27, '2026-11-01 09:13:05.000', TRUE,  21740, 0),
    (6, 28, '2026-11-01 09:13:35.000', TRUE,  27310, 0),
    (6, 29, '2026-11-01 09:14:11.000', TRUE,  38920, 1),
    (6, 30, '2026-11-01 09:14:58.000', TRUE,  46150, 0),
    (6, 31, '2026-11-01 09:15:53.000', FALSE, 63420, 2),
    -- play 7: tired session, slower; passes 1-2, then a wrong answer and a timeout on 3 -> score 2
    (7, 27, '2026-11-02 21:36:05.000', TRUE,  29880, 1),
    (7, 28, '2026-11-02 21:36:43.000', TRUE,  41260, 0),
    (7, 29, '2026-11-02 21:37:33.000', FALSE, 48100, 2),
    -- play 8: passes 1-6, then a wrong answer and a timeout on 7 -> score 6
    (8, 27, '2026-11-01 12:16:05.000', TRUE,  19620, 0),
    (8, 28, '2026-11-01 12:16:33.000', TRUE,  24870, 0),
    (8, 29, '2026-11-01 12:17:06.000', TRUE,  31450, 0),
    (8, 30, '2026-11-01 12:17:46.000', TRUE,  36980, 1),
    (8, 31, '2026-11-01 12:18:31.000', TRUE,  42310, 0),
    (8, 32, '2026-11-01 12:19:22.000', TRUE,  51770, 1),
    (8, 33, '2026-11-01 12:20:22.000', FALSE, 95300, 2),
    -- play 9: passes 1-5, then a wrong answer and a timeout on 6 -> score 5
    (9, 27, '2026-11-05 18:41:05.000', TRUE,  18930, 0),
    (9, 28, '2026-11-05 18:41:32.000', TRUE,  23540, 0),
    (9, 29, '2026-11-05 18:42:04.000', TRUE,  33860, 0),
    (9, 30, '2026-11-05 18:42:46.000', TRUE,  40120, 1),
    (9, 31, '2026-11-05 18:43:35.000', TRUE,  44680, 0),
    (9, 32, '2026-11-05 18:44:28.000', FALSE, 62600, 2);
