-- Brain Arcade: analysis queries (MySQL 8)
--
-- Most queries read the finished_play view (see schema.sql). It has one row
-- per FINISHED game play with:
--   player_id, play_id, session_id, game_id, started_at,
--   score       (highest level passed)
--   completion  (score / the game's top level, from 0 to 1)
-- so in-progress plays never drag the averages down.

USE brain_arcade;


-- ---------------------------------------------------------------------
-- 1. Does sleep affect performance? Average score per game for each
--    sleep group, using the check-in filled in before the session.
--    (JOIN + CASE + GROUP BY)
-- ---------------------------------------------------------------------
SELECT g.name AS game,
       CASE
         WHEN c.hours_slept < 6 THEN 'Under 6 hours'
         WHEN c.hours_slept < 8 THEN '6 to 8 hours'
         ELSE '8+ hours'
       END AS sleep_group,
       COUNT(*) AS plays,
       ROUND(AVG(fp.score), 2) AS avg_score
FROM finished_play fp
JOIN check_in c ON c.session_id = fp.session_id
JOIN game g     ON g.game_id = fp.game_id
WHERE c.hours_slept IS NOT NULL
GROUP BY g.name, sleep_group
ORDER BY g.name, MIN(c.hours_slept);


-- ---------------------------------------------------------------------
-- 2. How do age groups compare? Number of players and average score
--    per game for each age group (20-29, 30-39, ...), from the
--    player_profile view.
--    (JOIN + GROUP BY + COUNT DISTINCT)
-- ---------------------------------------------------------------------
SELECT g.name AS game,
       pp.age_group,
       COUNT(DISTINCT fp.player_id) AS players,
       COUNT(*) AS plays,
       ROUND(AVG(fp.score), 2) AS avg_score
FROM finished_play fp
JOIN player_profile pp ON pp.player_id = fp.player_id
JOIN game g            ON g.game_id = fp.game_id
GROUP BY g.name, pp.age_group
ORDER BY g.name, pp.age_group;


-- ---------------------------------------------------------------------
-- 3. Which players are improving? For each player and game: their first
--    score, their best score, and how many levels they gained. Players
--    need at least 3 finished plays of the game.
--    (GROUP BY + HAVING + correlated subquery)
-- ---------------------------------------------------------------------
SELECT p.username,
       g.name AS game,
       COUNT(*) AS plays,
       (SELECT first.score
        FROM finished_play first
        WHERE first.player_id = fp.player_id
          AND first.game_id = fp.game_id
        ORDER BY first.started_at
        LIMIT 1) AS first_score,
       MAX(fp.score) AS best_score
FROM finished_play fp
JOIN player p ON p.player_id = fp.player_id
JOIN game g   ON g.game_id = fp.game_id
GROUP BY p.username, g.name, fp.player_id, fp.game_id
HAVING COUNT(*) >= 3
ORDER BY best_score - first_score DESC, p.username
LIMIT 15;


-- ---------------------------------------------------------------------
-- 4. Which levels are hardest? The 20 levels with the lowest pass rate,
--    across all games. The inner JOIN leaves out levels nobody has
--    attempted yet (they have no pass rate). Ties go to the level with
--    more attempts, since its pass rate is more reliable.
--    (JOIN + GROUP BY + aggregate on a boolean + ORDER BY/LIMIT)
-- ---------------------------------------------------------------------
SELECT g.name AS game,
       l.level_number,
       COUNT(la.attempt_id) AS attempts,
       ROUND(100 * AVG(la.passed), 1) AS pass_pct,
       ROUND(AVG(CASE WHEN la.passed THEN la.duration_ms END) / 1000, 1) AS avg_seconds_when_passed
FROM level l
JOIN game g           ON g.game_id = l.game_id
JOIN level_attempt la ON la.level_id = l.level_id
GROUP BY g.name, l.level_number
ORDER BY pass_pct, attempts DESC
LIMIT 20;


-- ---------------------------------------------------------------------
-- 5. Who beats the average? Players whose average score on a game is
--    higher than that game's overall average score.
--    (GROUP BY + HAVING with a correlated subquery)
-- ---------------------------------------------------------------------
SELECT p.username,
       g.name AS game,
       ROUND(AVG(fp.score), 2) AS player_avg,
       ROUND((SELECT AVG(all_fp.score)
              FROM finished_play all_fp
              WHERE all_fp.game_id = fp.game_id), 2) AS game_avg
FROM finished_play fp
JOIN player p ON p.player_id = fp.player_id
JOIN game g   ON g.game_id = fp.game_id
GROUP BY p.username, g.name, fp.game_id
HAVING AVG(fp.score) > (SELECT AVG(all_fp.score)
                        FROM finished_play all_fp
                        WHERE all_fp.game_id = fp.game_id)
ORDER BY player_avg DESC, p.username;


-- ---------------------------------------------------------------------
-- 6. Does caffeine make up for lost sleep? Average completion for each
--    combination of sleep and caffeine. Completion is a percentage of
--    each game's top level, so games with different numbers of levels
--    can be averaged together.
--    (JOIN + two CASE groupings)
-- ---------------------------------------------------------------------
SELECT CASE WHEN c.hours_slept < 6 THEN 'Under 6 hours' ELSE '6+ hours' END AS sleep_group,
       CASE WHEN c.caffeine_drinks = 0 THEN 'No caffeine' ELSE 'Caffeine' END AS caffeine_group,
       COUNT(*) AS plays,
       ROUND(100 * AVG(fp.completion), 1) AS avg_pct_of_top_level
FROM finished_play fp
JOIN check_in c ON c.session_id = fp.session_id
WHERE c.hours_slept IS NOT NULL
  AND c.caffeine_drinks IS NOT NULL
GROUP BY sleep_group, caffeine_group
ORDER BY sleep_group, caffeine_group;
