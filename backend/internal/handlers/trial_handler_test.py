import pytest

from internal.data.database import DuplicateKeyError
from internal.errors import ConflictError, NotFoundError
from internal.handlers.trial_handler import TrialHandler
from internal.models.level_attempt import CreateLevelAttemptRequest
from internal.models.trial import RecordTrialsRequest
from internal.models.trial_test import level_rows


@pytest.fixture
def handler(fake_repo):
    return TrialHandler(fake_repo)


@pytest.fixture
def play(fake_repo):
    session = fake_repo.session_store.create(player_id=1)
    return fake_repo.game_play_store.create(session.session_id, 1)


def make_attempt(fake_repo, play, error_count=1):
    return fake_repo.level_attempt_store.create(
        play.play_id, CreateLevelAttemptRequest(1, True, 9000, error_count)
    )


@pytest.fixture
def attempt(fake_repo, play):
    return make_attempt(fake_repo, play)  # level_rows() has one incorrect trial (a timeout)


def request(rows=None):
    return RecordTrialsRequest.parse({"trials": rows or level_rows()})


def test_record_then_list(handler, play, attempt):
    result = handler.record_trials(play.play_id, attempt.attempt_id, request())
    assert result.created is True
    assert [t.trial_number for t in result.trials] == [1, 2, 3, 4, 5, 6]
    assert result.trials[3].lag == 2 and result.trials[0].attempt_id == attempt.attempt_id
    assert handler.list_trials(play.play_id, attempt.attempt_id) == result.trials


def test_identical_resend_is_accepted_again(handler, play, attempt):
    first = handler.record_trials(play.play_id, attempt.attempt_id, request())
    again = handler.record_trials(play.play_id, attempt.attempt_id, request())
    assert again.created is False and again.trials == first.trials


def test_different_resend_conflicts(handler, fake_repo, play, attempt):
    handler.record_trials(play.play_id, attempt.attempt_id, request())
    rows = level_rows()
    rows[0]["rt_ms"] = 701
    with pytest.raises(ConflictError):
        handler.record_trials(play.play_id, attempt.attempt_id, request(rows))
    with pytest.raises(ConflictError):  # fewer rows than stored
        handler.record_trials(play.play_id, attempt.attempt_id, request(level_rows()[:3]))
    assert len(fake_repo.trial_store.list_by_attempt(attempt.attempt_id)) == 6


def test_attempt_must_be_in_the_play(handler, fake_repo, play, attempt):
    other = fake_repo.game_play_store.create(play.session_id, 1)
    for play_id, attempt_id in (
        (other.play_id, attempt.attempt_id),
        (play.play_id, 99),
        (99, attempt.attempt_id),
    ):
        with pytest.raises(NotFoundError):
            handler.record_trials(play_id, attempt_id, request())
        with pytest.raises(NotFoundError):
            handler.list_trials(play_id, attempt_id)


def test_finished_play_takes_no_new_trials_but_accepts_a_replay(handler, fake_repo, play, attempt):
    later = make_attempt(fake_repo, play)
    handler.record_trials(play.play_id, attempt.attempt_id, request())
    fake_repo.game_play_store.finish(play.play_id)
    assert handler.record_trials(play.play_id, attempt.attempt_id, request()).created is False
    with pytest.raises(ConflictError):
        handler.record_trials(play.play_id, later.attempt_id, request())


@pytest.mark.parametrize("error_count", [0, 2, None])
def test_incorrect_trials_must_match_error_count(handler, fake_repo, play, error_count):
    attempt = make_attempt(fake_repo, play, error_count)
    with pytest.raises(ConflictError) as exc:
        handler.record_trials(play.play_id, attempt.attempt_id, request())
    assert "trials" in exc.value.details
    assert fake_repo.trial_store.list_by_attempt(attempt.attempt_id) == []


def test_concurrent_identical_resend_is_a_replay(handler, fake_repo, play, attempt, monkeypatch):
    store = fake_repo.trial_store
    create = store.create_many

    def lose_race(attempt_id, rows):
        create(attempt_id, rows)  # the other request commits first ...
        raise DuplicateKeyError("trial.PRIMARY")  # ... so this insert hits its key

    monkeypatch.setattr(store, "create_many", lose_race)
    result = handler.record_trials(play.play_id, attempt.attempt_id, request())
    assert result.created is False and len(result.trials) == 6


def test_concurrent_different_resend_conflicts(handler, fake_repo, play, attempt, monkeypatch):
    store = fake_repo.trial_store
    create = store.create_many
    other_rows = level_rows()
    other_rows[1]["stimulus"] = "1-somethingelse"

    def lose_race(attempt_id, rows):
        create(attempt_id, request(other_rows).trials)
        raise DuplicateKeyError("trial.PRIMARY")

    monkeypatch.setattr(store, "create_many", lose_race)
    with pytest.raises(ConflictError):
        handler.record_trials(play.play_id, attempt.attempt_id, request())
