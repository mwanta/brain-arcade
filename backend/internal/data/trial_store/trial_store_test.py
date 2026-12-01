"""Integration tests against the real MySQL database (skipped unless RUN_DB_TESTS=1).
Rows hang off `zz_test_` players from the `make_player` fixture and are deleted with them."""

import pymysql
import pytest

from internal.data.database import DuplicateKeyError
from internal.data.game_play_store import GamePlayStore
from internal.data.level_attempt_store import LevelAttemptStore
from internal.data.level_store import LevelStore
from internal.data.session_store import SessionStore
from internal.data.trial_store import TrialStore
from internal.models.level_attempt import CreateLevelAttemptRequest
from internal.models.trial import CreateTrialRequest, RecordTrialsRequest
from internal.models.trial_test import level_rows


@pytest.fixture
def player(make_player):
    return make_player()


@pytest.fixture
def play(db, player):
    session = SessionStore(db).create(player.player_id)
    return GamePlayStore(db).create(session.session_id, 1)


@pytest.fixture
def new_attempt(db, play):
    level = LevelStore(db).list_by_game(1)[0]
    attempts = LevelAttemptStore(db)

    def make(error_count=1):
        return attempts.create(
            play.play_id, CreateLevelAttemptRequest(level.level_id, True, 9000, error_count)
        )

    return make


def rows():
    return RecordTrialsRequest.parse({"trials": level_rows()}).trials


def test_create_many_and_read_back_in_order(db, new_attempt):
    attempt = new_attempt()
    store = TrialStore(db)
    created = store.create_many(attempt.attempt_id, rows())
    assert [t.values() for t in created] == [r.values() for r in rows()]
    assert [t.trial_number for t in created] == [1, 2, 3, 4, 5, 6]
    assert created[3].lag == 2 and created[4].similarity == 3 and created[5].response is None
    assert all(isinstance(t.correct, bool) for t in created)
    assert store.list_by_attempt(attempt.attempt_id) == created


def test_list_by_play_in_attempt_order(db, play, new_attempt):
    first, second = new_attempt(), new_attempt()
    store = TrialStore(db)
    store.create_many(second.attempt_id, rows()[:2])
    store.create_many(first.attempt_id, rows())
    assert [(t.attempt_id, t.trial_number) for t in store.list_by_play(play.play_id)] == [
        (first.attempt_id, n) for n in range(1, 7)
    ] + [(second.attempt_id, 1), (second.attempt_id, 2)]


def test_duplicate_key_raises_and_stores_nothing(db, new_attempt):
    attempt = new_attempt()
    store = TrialStore(db)
    store.create_many(attempt.attempt_id, rows()[:3])
    with pytest.raises(DuplicateKeyError):
        store.create_many(attempt.attempt_id, rows()[2:])  # trial 3 again, then 4-6
    assert [t.trial_number for t in store.list_by_attempt(attempt.attempt_id)] == [1, 2, 3]


def test_check_constraint_rejects_a_bad_row(db, new_attempt):
    attempt = new_attempt()
    store = TrialStore(db)
    bad = CreateTrialRequest(2, "repeat", "1-x", 2, None, "seen", True, 100, 500, "key")  # refers to itself
    with pytest.raises((pymysql.err.OperationalError, pymysql.err.IntegrityError)):
        store.create_many(attempt.attempt_id, [rows()[0], bad])
    timeout_with_rt = CreateTrialRequest(1, "new", "1-x", None, None, None, False, 0, 500, None)
    with pytest.raises((pymysql.err.OperationalError, pymysql.err.IntegrityError)):
        store.create_many(attempt.attempt_id, [timeout_with_rt])
    assert store.list_by_attempt(attempt.attempt_id) == []


def test_trials_cascade_when_the_player_is_deleted(db, player, new_attempt):
    attempt = new_attempt()
    store = TrialStore(db)
    store.create_many(attempt.attempt_id, rows())
    with db.cursor() as cur:
        cur.execute("DELETE FROM player WHERE player_id = %(id)s", {"id": player.player_id})
    assert store.list_by_attempt(attempt.attempt_id) == []
