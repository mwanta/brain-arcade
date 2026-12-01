"""In-memory TrialStore with the same interface, used by handler and route tests."""

from internal.data.database import DuplicateKeyError


class FakeTrialStore:
    def __init__(self, attempt_store=None):
        """`attempt_store` (a FakeLevelAttemptStore) is only needed for list_by_play."""
        self._by_attempt = {}
        self._attempts = attempt_store

    def create_many(self, attempt_id, rows):
        stored = self._by_attempt.get(attempt_id, {})
        numbers = [row.trial_number for row in rows]
        if len(set(numbers)) != len(numbers) or any(n in stored for n in numbers):
            raise DuplicateKeyError("trial.PRIMARY")  # like MySQL: nothing is stored
        trials = {row.trial_number: row.to_trial(attempt_id) for row in rows}
        self._by_attempt[attempt_id] = {**stored, **trials}
        return self.list_by_attempt(attempt_id)

    def list_by_attempt(self, attempt_id):
        stored = self._by_attempt.get(attempt_id, {})
        return [stored[n] for n in sorted(stored)]

    def list_by_play(self, play_id):
        attempts = self._attempts.list_by_play(play_id) if self._attempts else []
        return [t for a in attempts for t in self.list_by_attempt(a.attempt_id)]
