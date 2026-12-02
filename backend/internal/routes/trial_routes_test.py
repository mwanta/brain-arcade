import pytest

from internal.models.trial_test import level_rows
from internal.server import create_app


@pytest.fixture
def client(fake_repo):
    return create_app(repo=fake_repo).test_client()


@pytest.fixture
def play_id(client):
    sid = client.post("/api/sessions", json={"player_id": 1}).get_json()["session_id"]
    return client.post("/api/game-plays", json={"session_id": sid, "game_id": 1}).get_json()["play_id"]


def new_attempt(client, play_id, error_count=1):
    res = client.post(
        f"/api/game-plays/{play_id}/attempts",
        json={"level_id": 1, "passed": True, "duration_ms": 9000, "error_count": error_count},
    )
    return res.get_json()["attempt_id"]


def url(play_id, attempt_id):
    return f"/api/game-plays/{play_id}/attempts/{attempt_id}/trials"


def test_post_201_then_identical_resend_200(client, play_id):
    attempt_id = new_attempt(client, play_id)
    res = client.post(url(play_id, attempt_id), json={"trials": level_rows()})
    assert res.status_code == 201
    body = res.get_json()
    assert [t["trial_number"] for t in body] == [1, 2, 3, 4, 5, 6]
    assert body[4] == {
        "attempt_id": attempt_id,
        "trial_number": 5,
        "trial_type": "lure",
        "stimulus": "1-00000000000000005",
        "ref_trial": 2,
        "similarity": 3,
        "response": "lookalike",
        "correct": True,
        "onset_ms": 6000,
        "rt_ms": 700,
        "input": "key",
        "lag": 2,
    }
    again = client.post(url(play_id, attempt_id), json={"trials": level_rows()})
    assert again.status_code == 200 and again.get_json() == body
    assert client.get(url(play_id, attempt_id)).get_json() == body


def test_conflicts(client, play_id):
    attempt_id = new_attempt(client, play_id)
    client.post(url(play_id, attempt_id), json={"trials": level_rows()})
    changed = level_rows()
    changed[2]["input"] = "tap"
    assert client.post(url(play_id, attempt_id), json={"trials": changed}).status_code == 409

    mismatch = new_attempt(client, play_id, error_count=0)
    res = client.post(url(play_id, mismatch), json={"trials": level_rows()})
    assert res.status_code == 409 and "trials" in res.get_json()["details"]

    later = new_attempt(client, play_id)
    client.post(f"/api/game-plays/{play_id}/finish")
    assert client.post(url(play_id, later), json={"trials": level_rows()}).status_code == 409
    assert client.post(url(play_id, attempt_id), json={"trials": level_rows()}).status_code == 200


def test_not_found_and_validation(client, play_id):
    attempt_id = new_attempt(client, play_id)
    assert client.post(url(play_id, 99), json={"trials": level_rows()}).status_code == 404
    assert client.post(url(99, attempt_id), json={"trials": level_rows()}).status_code == 404
    assert client.get(url(99, attempt_id)).status_code == 404

    bad = level_rows()
    bad[3]["ref_trial"] = 4
    res = client.post(url(play_id, attempt_id), json={"trials": bad})
    assert res.status_code == 400 and set(res.get_json()["details"]) == {"trials[3].ref_trial"}
    assert client.post(url(play_id, attempt_id), data="not json").status_code == 400
    assert client.post(url(play_id, attempt_id), json={"trials": []}).status_code == 400
    assert client.get(url(play_id, attempt_id)).get_json() == []
