"""A level attempt's trials (every answer in the level), sent once when the level ends.

Rules: the attempt must belong to the play; a resend of exactly the stored trials is
accepted again (so a client can retry after a lost response), while different trials
conflict; new trials can't be added to a finished play; and the number of incorrect
trials must equal the attempt's error_count. Takes and returns models; no HTTP or SQL.
"""

from internal.data.database import DuplicateKeyError
from internal.errors import ConflictError, NotFoundError
from internal.models.trial import RecordedTrials


class TrialHandler:
    def __init__(self, repo):
        self._plays = repo.game_play_store
        self._attempts = repo.level_attempt_store
        self._trials = repo.trial_store

    def record_trials(self, play_id, attempt_id, req):
        """Returns RecordedTrials: created=True for a new save, False for an identical resend."""
        play, attempt = self._get_attempt(play_id, attempt_id)
        stored = self._trials.list_by_attempt(attempt_id)
        if stored:
            return _replay(attempt_id, stored, req)
        if play.finished_at is not None:
            raise ConflictError(f"Game play {play_id} has already finished")
        if attempt.error_count != req.incorrect_count:
            raise ConflictError(
                "Trials don't match the attempt",
                {
                    "trials": f"{req.incorrect_count} incorrect trials, but attempt {attempt_id} "
                    f"has error_count {attempt.error_count}"
                },
            )
        try:
            return RecordedTrials(self._trials.create_many(attempt_id, req.trials), created=True)
        except DuplicateKeyError:  # a concurrent resend got there first: compare with what it stored
            return _replay(attempt_id, self._trials.list_by_attempt(attempt_id), req)

    def list_trials(self, play_id, attempt_id):
        self._get_attempt(play_id, attempt_id)
        return self._trials.list_by_attempt(attempt_id)

    def _get_attempt(self, play_id, attempt_id):
        play = self._plays.get_by_id(play_id)
        attempt = self._attempts.get_by_id(attempt_id)
        if play is None or attempt is None or attempt.play_id != play_id:
            raise NotFoundError(f"Attempt {attempt_id} not found in game play {play_id}")
        return play, attempt


def _replay(attempt_id, stored, req):
    if [t.values() for t in stored] == [row.values() for row in req.trials]:
        return RecordedTrials(stored, created=False)
    raise ConflictError(
        "Different trials are already stored for this attempt",
        {"trials": f"Attempt {attempt_id} already has {len(stored)} stored trials that differ"},
    )
