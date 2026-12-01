-- Check-in buckets (the check_in_factor view, so the cut points are the view's) for the
-- sessions of every finished play of one game.
SELECT f.session_id, f.factor, f.bucket, f.bucket_order
FROM check_in_factor f
WHERE f.session_id IN (SELECT session_id FROM game_play
                       WHERE game_id = %(game_id)s AND finished_at IS NOT NULL)
ORDER BY f.session_id, f.factor
