
-- ---- Flexibility (game 5): a rule-switching color-word game ------------------------
-- Each level is 12 words. time_limit is per word (ms), max_errors is the mistakes allowed,
-- switch_probability is the chance the rule (INK or WORD) flips between words, and
-- conflict_ratio is the share of words whose ink color and meaning disagree.
INSERT INTO game (game_id, domain_id, name, instructions) VALUES
    (5, 4, 'Flexibility', 'A color word appears in colored ink. A label tells you the rule: tap the INK color, or tap the WORD. The rule keeps changing, so read the label every time. Answer every word within the time limit and stay within the error allowance to pass. Wrong answers and timeouts each count as one error.');

INSERT INTO level (level_id, game_id, level_number) VALUES
    (27, 5, 1), (28, 5, 2), (29, 5, 3), (30, 5, 4), (31, 5, 5), (32, 5, 6), (33, 5, 7), (34, 5, 8), (35, 5, 9), (36, 5, 10);

-- setting types: 2 time_limit, 4 max_errors, 5 trial_count, 6 switch_probability, 9 conflict_ratio
INSERT INTO level_setting (level_id, setting_type_id, setting_value) VALUES
    (27, 2, 4000), (27, 4, 3), (27, 5, 12), (27, 6, 0.20), (27, 9, 0.30),
    (28, 2, 3600), (28, 4, 2), (28, 5, 12), (28, 6, 0.25), (28, 9, 0.35),
    (29, 2, 3200), (29, 4, 2), (29, 5, 12), (29, 6, 0.30), (29, 9, 0.40),
    (30, 2, 2900), (30, 4, 2), (30, 5, 12), (30, 6, 0.35), (30, 9, 0.45),
    (31, 2, 2600), (31, 4, 2), (31, 5, 12), (31, 6, 0.40), (31, 9, 0.50),
    (32, 2, 2300), (32, 4, 2), (32, 5, 12), (32, 6, 0.45), (32, 9, 0.55),
    (33, 2, 2000), (33, 4, 1), (33, 5, 12), (33, 6, 0.50), (33, 9, 0.60),
    (34, 2, 1800), (34, 4, 1), (34, 5, 12), (34, 6, 0.55), (34, 9, 0.65),
    (35, 2, 1600), (35, 4, 1), (35, 5, 12), (35, 6, 0.60), (35, 9, 0.70),
    (36, 2, 1400), (36, 4, 1), (36, 5, 12), (36, 6, 0.65), (36, 9, 0.75);
