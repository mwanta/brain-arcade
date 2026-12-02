"""Data access for the `trial` table: every answer in a level attempt. Queries live in ./sql/*.sql."""

from pathlib import Path

from internal.data.sql_loader import load_queries
from internal.models.trial import Trial

_SQL = load_queries(Path(__file__).parent / "sql")


class TrialStore:
    def __init__(self, database):
        self._db = database

    def create_many(self, attempt_id, rows):
        """Inserts one level's CreateTrialRequest rows in a single transaction and returns the
        attempt's trials. Raises DuplicateKeyError, with nothing stored, if any trial_number
        already exists for the attempt (never INSERT IGNORE: the caller compares and decides)."""
        with self._db.cursor() as cur:
            cur.executemany(
                _SQL["create"],
                [
                    {
                        "attempt_id": attempt_id,
                        "trial_number": row.trial_number,
                        "trial_type": row.trial_type,
                        "stimulus": row.stimulus,
                        "ref_trial": row.ref_trial,
                        "similarity": row.similarity,
                        "response": row.response,
                        "correct": row.correct,
                        "onset_ms": row.onset_ms,
                        "rt_ms": row.rt_ms,
                        "input": row.input,
                    }
                    for row in rows
                ],
            )
        return self.list_by_attempt(attempt_id)

    def list_by_attempt(self, attempt_id):
        """In trial_number order."""
        with self._db.cursor() as cur:
            cur.execute(_SQL["list_by_attempt"], {"attempt_id": attempt_id})
            return [_to_trial(row) for row in cur.fetchall()]

    def list_by_play(self, play_id):
        """Every trial of a play: attempts in the order played, then trial_number."""
        with self._db.cursor() as cur:
            cur.execute(_SQL["list_by_play"], {"play_id": play_id})
            return [_to_trial(row) for row in cur.fetchall()]


def _to_trial(row):
    return Trial(**{**row, "correct": bool(row["correct"])})
