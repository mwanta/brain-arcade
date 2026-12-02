from datetime import datetime, timedelta

import pytest

from internal.handlers.memory_stats_handler_test import CELL, LURES, k_for, line, synthetic_trials
from internal.models.memory_stats_test import trials
from internal.models.trial_test import level_rows
from internal.server import create_app


@pytest.fixture
def client(fake_repo):
    return create_app(repo=fake_repo).test_client()


@pytest.fixture
def play_id(client):
    sid = client.post("/api/sessions", json={"player_id": 1}).get_json()["session_id"]
    return client.post("/api/game-plays", json={"session_id": sid, "game_id": 1}).get_json()["play_id"]


def test_recognition(client, fake_repo, play_id):
    store = fake_repo.memory_stats_store
    store.add_play(play_id, 1, 1, 1, datetime(2026, 11, 30, 9, 0), 30, finished=False)
    store.add_level(play_id, 1, trials(level_rows()), level_id=1, level_number=1, lag_min=2)
    res = client.get(f"/api/game-plays/{play_id}/recognition")
    assert res.status_code == 200
    body = res.get_json()
    assert body["play_id"] == play_id and body["rec"] == 1.0 and body["bias"] == 0.0
    assert body["counts"] == {
        "n_new": 3,
        "n_new_eligible": 1,
        "new_seen": 0,
        "new_lookalike": 0,
        "new_eligible_seen": 0,
        "new_eligible_lookalike": 0,
        "n_repeat": 1,
        "repeat_seen": 1,
        "repeat_lookalike": 0,
        "n_lure": 1,
        "lure_lookalike": 1,
        "timeouts": 1,
    }
    assert body["levels"][0]["attempt_id"] == 1 and body["levels"][0]["level_number"] == 1
    assert body["per_bin"] == [{"bin": 3, "answered": 1, "lookalike": 1, "rate": 1.0}]
    assert body["per_lag_band"] == [{"band": "2-5", "answered": 1, "lookalike": 1, "rate": 1.0}]
    assert client.get("/api/game-plays/99/recognition").status_code == 404


def test_memory_age_validation_and_not_found(client):
    assert client.get("/api/players/1/stats/memory-age").status_code == 400
    assert client.get("/api/players/1/stats/memory-age?game_id=x").status_code == 400
    assert client.get("/api/players/99/stats/memory-age?game_id=1").status_code == 404
    assert client.get("/api/players/1/stats/memory-age?game_id=99").status_code == 404


def test_memory_age_without_plays(client):
    res = client.get("/api/players/1/stats/memory-age?game_id=1")
    assert res.status_code == 200
    body = res.get_json()
    assert body["status"] == "no_plays" and body["game_id"] == 1 and body["memory_age"] is None
    assert body["current"] is None and body["latest_play"] is None and body["history"] == []
    assert body["change"] == {
        "available": False,
        "meaningful": False,
        "direction": None,
        "delta": None,
        "threshold": None,
    }
    assert body["trend"] == {"direction": None, "slope_per_play": None, "se": None}
    assert body["norm"]["version"] == "la-norm-0.2" and body["norm"]["ready"] is False
    assert body["norm"]["peak_age"] == 22 and body["note"].startswith("An estimate from a game")


def test_memory_age_with_a_norm(client, fake_repo):
    store, now = fake_repo.memory_stats_store, datetime.now()
    for i in range(25):
        age = 22 + 2 * i
        store.add_play(100 + i, 100 + i, 100 + i, 1, now - timedelta(days=3), age)
        store.add_level(100 + i, 100 + i, synthetic_trials({CELL: (LURES, k_for(line(age)))}))
    store.add_play(1, 1, 1, 1, now - timedelta(days=1), 30)
    store.add_level(1, 1, synthetic_trials({CELL: (LURES, k_for(line(30)))}))
    body = client.get("/api/players/1/stats/memory-age?game_id=1").get_json()
    assert body["status"] == "provisional" and body["norm"]["ready"] and body["norm"]["players"] == 25
    assert body["memory_age"]["estimate"] == pytest.approx(30, abs=0.5)
    assert body["memory_age"]["low"] < 30 < body["memory_age"]["high"]
    assert body["gap_band"] == "typical" and body["current"]["plays_used"] == 1
    assert body["latest_play"]["play_id"] == 1 and body["latest_play"]["flags"] == []
    assert body["history"][0]["memory_age"] == body["memory_age"]["estimate"]
    assert body["current"]["ability"] == body["history"][0]["ability"]
