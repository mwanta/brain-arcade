"""Memory stats SQL against MySQL (skipped unless RUN_DB_TESTS=1): the recognition_* views and
the memory-age queries on hand-built plays, checked against the Python counts that the fake
store uses. Rows hang off `zz_test_` players and are deleted with them. Tests that need the
Lookalikes catalog (levels with a lag_min setting) or its seeded plays skip without them."""

from datetime import date
from types import SimpleNamespace

import pytest

from internal.data.check_in_store import CheckInStore
from internal.data.game_play_store import GamePlayStore
from internal.data.game_store import GameStore
from internal.data.level_attempt_store import LevelAttemptStore
from internal.data.level_setting_store import LevelSettingStore
from internal.data.level_store import LevelStore
from internal.data.memory_stats_store import MemoryStatsStore
from internal.data.repository import Repository
from internal.data.session_store import SessionStore
from internal.data.trial_store import TrialStore
from internal.handlers.memory_stats_handler import MemoryStatsHandler
from internal.models.check_in import CreateCheckInRequest
from internal.models.level_attempt import CreateLevelAttemptRequest
from internal.models.memory_stats import (
    LureCell,
    MemoryAgeQuery,
    Recognition,
    RecognitionCounts,
    lure_cells,
)
from internal.models.memory_stats_test import assert_rates, load_scoring_vectors
from internal.models.trial import RecordTrialsRequest
from internal.models.trial_test import level_rows, row

LOOKALIKES = "Lookalikes"


def as_objects(rows):
    return [SimpleNamespace(**r) for r in rows]


@pytest.fixture
def lookalikes(db):
    """(game_id, {lag_min: level}) for the Lookalikes catalog, or skip."""
    game = next((g for g in GameStore(db).list_all() if g.name == LOOKALIKES), None)
    if game is None:
        pytest.skip("Lookalikes catalog not loaded")
    levels = {lvl.level_id: lvl for lvl in LevelStore(db).list_by_game(game.game_id)}
    by_lag = {}
    for setting in LevelSettingStore(db).list_by_game(game.game_id):
        if setting.name == "lag_min":
            by_lag.setdefault(int(setting.value), levels[setting.level_id])
    return game.game_id, by_lag


@pytest.fixture
def record(db, make_player):
    """record(game_id, [(level_id, rows)], finish=True, check_in=None, player=None) -> play:
    one play with an attempt (error_count = incorrect rows) and its trials per level."""
    sessions, plays, attempts, trial_store = (
        SessionStore(db),
        GamePlayStore(db),
        LevelAttemptStore(db),
        TrialStore(db),
    )

    def make(game_id, levels, finish=True, check_in=None, player=None):
        player = player or make_player(date(1980, 1, 1))
        session = sessions.create(player.player_id)
        if check_in:
            CheckInStore(db).create(session.session_id, check_in)
        play = plays.create(session.session_id, game_id)
        for level_id, rows in levels:
            req = RecordTrialsRequest.parse({"trials": rows})
            attempt = attempts.create(
                play.play_id, CreateLevelAttemptRequest(level_id, True, 9000, req.incorrect_count)
            )
            trial_store.create_many(attempt.attempt_id, req.trials)
        return plays.finish(play.play_id) if finish else play

    return make


def game_one_level(db):
    """A level with no lag_min setting (game 1), so every new trial is eligible."""
    return LevelStore(db).list_by_game(1)[0]


def second_level_rows():
    """A slip on every type: a seen false alarm, a repeat called lookalike, a missed lure."""
    return [
        row(1),
        row(2),
        row(3, response="seen"),
        row(4, "repeat", "lookalike", ref=1),
        row(5, "lure", "seen", ref=2, similarity=1),
        row(6),
        row(7, response="lookalike"),
    ]


def test_views_match_python_counts_for_a_hand_built_play(db, record):
    level = game_one_level(db)
    first, second = level_rows(), second_level_rows()
    play = record(1, [(level.level_id, first), (level.level_id, second)])
    store = MemoryStatsStore(db)

    levels = store.recognition_levels(play.play_id)
    assert [lvl.level_number for lvl in levels] == [level.level_number] * 2
    for lvl, rows in zip(levels, (first, second)):
        expected = Recognition.from_counts(RecognitionCounts.from_trials(as_objects(rows), 0))
        assert lvl.lag_min == 0 and lvl.score.counts == expected.counts
        assert_rates(
            lvl.score,
            {name: getattr(expected, name) for name in ("rec", "ldi", "rec_all", "ldi_all", "bias")},
        )

    total = RecognitionCounts.from_trials(as_objects(first), 0) + RecognitionCounts.from_trials(
        as_objects(second), 0
    )
    whole = store.recognition_play(play.play_id)
    assert whole.counts == total
    expected = Recognition.from_counts(total)  # rates from the summed counts, not averaged
    assert_rates(
        whole, {name: getattr(expected, name) for name in ("rec", "ldi", "rec_all", "ldi_all", "bias")}
    )
    assert whole.rec == pytest.approx(1 / 2 - 1 / 8) and whole.bias == pytest.approx(1 / 2 - 1 / 8)

    assert store.recognition_cells(play.play_id) == [
        LureCell(play.play_id, 1, "2-5", 1, 1, 0),
        LureCell(play.play_id, 3, "2-5", 1, 1, 1),
    ]
    assert store.recognition_play(0) is None and store.recognition_levels(0) == []


def test_eligibility_uses_the_levels_lag_min(db, record, lookalikes):
    game_id, by_lag = lookalikes
    lag_min, level = max(by_lag.items())
    rows = [row(n) for n in range(1, lag_min + 1)]
    rows[0]["response"], rows[0]["correct"] = "lookalike", False  # an opening-only false alarm
    rows += [row(lag_min + 1), row(lag_min + 2, "lure", ref=lag_min + 1, similarity=2)]
    rows[-1]["ref_trial"] = 2  # lag = lag_min - 1
    play = record(game_id, [(level.level_id, rows)])
    [lvl] = MemoryStatsStore(db).recognition_levels(play.play_id)
    counts = RecognitionCounts.from_trials(as_objects(rows), lag_min)
    assert lvl.lag_min == lag_min and lvl.score.counts == counts
    assert counts.n_new_eligible == 1 and counts.new_lookalike == 1 and counts.new_eligible_lookalike == 0
    assert lvl.score.ldi == pytest.approx(1.0) and lvl.score.ldi_all == pytest.approx(1 - 1 / (lag_min + 1))


def test_memory_age_queries(db, record, make_player):
    level = game_one_level(db)
    me = make_player(date(1980, 1, 1))
    first = record(
        1, [(level.level_id, level_rows())], player=me, check_in=CreateCheckInRequest(hours_slept=5.5)
    )
    second = record(1, [(level.level_id, second_level_rows())], player=me)
    unfinished = record(1, [(level.level_id, level_rows())], player=me, finish=False)
    store = MemoryStatsStore(db)

    rows = {r.play_id: r for r in store.norm_plays(1) if r.player_id == me.player_id}
    assert set(rows) == {first.play_id, second.play_id}
    assert (rows[first.play_id].play_number, rows[second.play_id].play_number) == (1, 2)
    started = rows[first.play_id].started_at
    assert rows[first.play_id].age == started.year - 1980 - ((started.month, started.day) < (1, 1))
    assert rows[second.play_id].score.counts == RecognitionCounts.from_trials(
        as_objects(second_level_rows()), 0
    )

    cells = [c for c in store.play_cells(1) if c.play_id in rows]
    assert sorted(cells, key=lambda c: (c.play_id, c.bin)) == sorted(
        lure_cells(first.play_id, as_objects(level_rows()))
        + lure_cells(second.play_id, as_objects(second_level_rows())),
        key=lambda c: (c.play_id, c.bin),
    )
    assert all(c.play_id != unfinished.play_id for c in store.play_cells(1))

    buckets = [b for b in store.check_ins(1) if b.session_id == first.session_id]
    assert [(b.factor, b.bucket) for b in buckets] == [("sleep", "under_6h")]


def test_scoring_vectors_through_the_views(db, record, lookalikes):
    vectors = load_scoring_vectors()
    game_id, by_lag = lookalikes
    levels = {**{lag: (game_id, lvl) for lag, lvl in by_lag.items()}, 0: (1, game_one_level(db))}
    checked = 0
    for name, lag_min, rows, expected in vectors:
        if lag_min not in levels:
            continue
        game, level = levels[lag_min]
        play = record(game, [(level.level_id, rows)], finish=False)
        [lvl] = MemoryStatsStore(db).recognition_levels(play.play_id)
        assert_rates(lvl.score, expected, name)
        assert_rates(MemoryStatsStore(db).recognition_play(play.play_id), expected, name)
        checked += 1
    assert (
        checked >= len(vectors) // 2
    ), f"only {checked} of {len(vectors)} vectors had a level with their lagMin"


def test_every_attempt_with_trials_counts_its_incorrect_trials_as_errors(db):
    with db.cursor() as cur:
        cur.execute(
            "SELECT la.attempt_id, la.error_count, SUM(NOT t.correct) AS incorrect"
            " FROM level_attempt la JOIN trial t ON t.attempt_id = la.attempt_id"
            " GROUP BY la.attempt_id, la.error_count"
            " HAVING NOT (la.error_count <=> SUM(NOT t.correct)) LIMIT 5"
        )
        mismatches = cur.fetchall()
    assert not mismatches, mismatches


def test_seeded_norm_has_the_literature_shape(db, make_player, lookalikes):
    game_id, _ = lookalikes
    newcomer = make_player(date(1990, 1, 1))
    result = MemoryStatsHandler(Repository.from_database(db)).memory_age(
        newcomer.player_id, MemoryAgeQuery(game_id)
    )
    if result.norm.players < 20:
        pytest.skip(f"only {result.norm.players} seeded players with valid Lookalikes plays")
    assert result.status == "no_plays"
    assert result.norm.ready, result.norm
    assert result.norm.detail_per_decade < 0 and result.norm.ldi_per_decade < 0, result.norm
    assert abs(result.norm.rec_per_decade) <= 0.02, result.norm
