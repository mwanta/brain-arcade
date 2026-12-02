"""The fake must return what the SQL does: finished plays only, numbered per player,
counts summed over levels, and check-ins bucketed like the check_in_factor view."""

from datetime import datetime
from types import SimpleNamespace

from internal.data.memory_stats_store.fake_memory_stats_store import FakeMemoryStatsStore
from internal.models.memory_stats import LureCell
from internal.models.trial_test import level_rows


def trials():
    return [SimpleNamespace(**r) for r in level_rows()]


def test_norm_plays_are_finished_plays_numbered_per_player():
    store = FakeMemoryStatsStore()
    store.add_play(3, 7, 30, 50, datetime(2026, 11, 3), 40)
    store.add_play(1, 7, 10, 50, datetime(2026, 11, 1), 40)
    store.add_play(2, 8, 20, 50, datetime(2026, 11, 2), 25)
    store.add_play(4, 7, 40, 50, datetime(2026, 11, 4), 40, finished=False)
    store.add_play(5, 7, 50, 1, datetime(2026, 11, 5), 40)  # another game
    for play_id in (1, 3):
        store.add_level(play_id, play_id, trials(), lag_min=2)
        store.add_level(play_id, play_id + 100, trials(), lag_min=2)
    rows = store.norm_plays(50)
    assert [(r.play_id, r.player_id, r.play_number) for r in rows] == [(1, 7, 1), (3, 7, 2), (2, 8, 1)]
    assert rows[0].score.counts.n_new == 6 and rows[0].score.counts.n_new_eligible == 2
    assert rows[2].score.counts.trials == 0 and rows[2].score.rec is None
    assert {c.play_id for c in store.play_cells(50)} == {1, 3}
    assert store.recognition_cells(1) == [LureCell(1, 3, "2-5", 2, 2, 2)]
    assert [lvl.attempt_id for lvl in store.recognition_levels(1)] == [1, 101]
    assert store.recognition_play(2) is None and store.recognition_play(1).counts.n_lure == 2


def test_check_ins_use_the_view_buckets():
    store = FakeMemoryStatsStore()
    store.add_play(1, 7, 10, 50, datetime(2026, 11, 1), 40)
    store.add_play(2, 7, 20, 50, datetime(2026, 11, 2), 40, finished=False)
    store.add_check_in(10, hours_slept=5.9, caffeine_drinks=3, stress_level=4, exercised=False)
    store.add_check_in(20, hours_slept=8)
    assert [(b.factor, b.bucket, b.bucket_order) for b in store.check_ins(50)] == [
        ("sleep", "under_6h", 1),
        ("caffeine", "3_plus", 3),
        ("stress", "high", 3),
        ("exercise", "did_not_exercise", 1),
    ]
