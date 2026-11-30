-- Add Missing Piece to an existing database: its domain (logical_reasoning), game,
-- setting types, levels and level settings. Run with the MySQL client against
-- brain_arcade. Safe to run more than once: rows that already exist are updated.
-- Catalog data only, using the existing tables. IDs are resolved by name and level
-- number, so they can differ from seed.sql. The level table below must stay identical
-- to the one in seed.sql (CI checks that both give the same catalog).
USE brain_arcade;

START TRANSACTION;

INSERT INTO cognitive_domain (name, description)
VALUES ('logical_reasoning', 'Finding the rules behind patterns and applying them to new problems.')
ON DUPLICATE KEY UPDATE description = VALUES(description);

INSERT INTO game (domain_id, name, instructions)
SELECT d.domain_id, 'Missing Piece', 'Each puzzle is a 3 x 3 grid of shapes with one piece missing. Every row follows the same hidden rules, for example a shape growing along the row or each row using the same three shapes. Work out the rules and pick the piece that completes the grid before time runs out. Wrong answers and timeouts each count as one error; stay within the error allowance to pass the level.'
FROM cognitive_domain d
WHERE d.name = 'logical_reasoning'
ON DUPLICATE KEY UPDATE domain_id = VALUES(domain_id), instructions = VALUES(instructions);

-- Every setting type the game uses. Older databases may lack trial_count or have the
-- earlier game-specific descriptions of the shared ones.
INSERT INTO setting_type (name, unit, description) VALUES
    ('time_limit',   'ms',      'Time allowed for each answer (a comparison, round or puzzle, depending on the game); running out counts as an error.'),
    ('max_errors',   'errors',  'Most errors (wrong answers and timeouts) allowed while still passing a level; games that give lives instead leave it out.'),
    ('trial_count',  'trials',  'Number of trials in a level, such as comparisons or puzzles.'),
    ('rule_count',   'rules',   'Hidden rules each puzzle follows, one per changing feature (shape, size, count, ...).'),
    ('rule_kinds',   'kinds',   'Kinds of rule that can appear: 1 progression only, 2 adds distribution of three, 3 adds arithmetic.'),
    ('option_count', 'options', 'Answer choices offered for the missing piece.')
ON DUPLICATE KEY UPDATE unit = VALUES(unit), description = VALUES(description);

INSERT INTO level (game_id, level_number)
SELECT g.game_id, c.level_number
FROM game g
CROSS JOIN (
    SELECT 1 AS level_number UNION ALL SELECT 2 UNION ALL SELECT 3
    UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6
    UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9 UNION ALL SELECT 10
) c
WHERE g.name = 'Missing Piece'
ON DUPLICATE KEY UPDATE level_number = VALUES(level_number);

-- time_limit is per puzzle in ms; trial_count is puzzles per level.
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
JOIN game g ON g.name = 'Missing Piece'
JOIN level l ON l.game_id = g.game_id AND l.level_number = c.level_number
JOIN setting_type st
  ON st.name IN ('time_limit', 'max_errors', 'trial_count', 'rule_count', 'rule_kinds', 'option_count')
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);

COMMIT;
