"""The fake must behave like TrialStore: all-or-nothing inserts that raise DuplicateKeyError."""

import pytest

from internal.data.database import DuplicateKeyError
from internal.data.level_attempt_store.fake_level_attempt_store import FakeLevelAttemptStore
from internal.data.trial_store.fake_trial_store import FakeTrialStore
from internal.models.level_attempt import CreateLevelAttemptRequest
from internal.models.trial import CreateTrialRequest


def rows(*numbers):
    return [
        CreateTrialRequest(n, "new", f"1-{n}", None, None, "new", True, 1000 * n, 600, "click")
        for n in numbers
    ]


def test_create_and_list_in_trial_order():
    store = FakeTrialStore()
    created = store.create_many(5, rows(1, 2, 3))
    assert [t.trial_number for t in created] == [1, 2, 3]
    assert all(t.attempt_id == 5 for t in created)
    assert store.list_by_attempt(5) == created
    assert store.list_by_attempt(6) == []


def test_repeated_key_raises_and_stores_nothing():
    store = FakeTrialStore()
    store.create_many(5, rows(1, 2))
    with pytest.raises(DuplicateKeyError):
        store.create_many(5, rows(2, 3))
    with pytest.raises(DuplicateKeyError):
        store.create_many(6, rows(1, 1))
    assert [t.trial_number for t in store.list_by_attempt(5)] == [1, 2]
    assert store.list_by_attempt(6) == []


def test_list_by_play_follows_attempt_order():
    attempts = FakeLevelAttemptStore()
    first = attempts.create(1, CreateLevelAttemptRequest(1, True))
    second = attempts.create(1, CreateLevelAttemptRequest(2, True))
    other_play = attempts.create(2, CreateLevelAttemptRequest(1, True))
    store = FakeTrialStore(attempts)
    store.create_many(second.attempt_id, rows(1))
    store.create_many(first.attempt_id, rows(1, 2))
    store.create_many(other_play.attempt_id, rows(1))
    assert [(t.attempt_id, t.trial_number) for t in store.list_by_play(1)] == [
        (first.attempt_id, 1),
        (first.attempt_id, 2),
        (second.attempt_id, 1),
    ]
