"""Read-only cross-table queries for Lookalikes memory stats: recognition scores per play
and level (the recognition_* views in schema.sql), and the per-play counts, lure cells and
check-ins that the memory-age method needs. Queries live in ./sql/*.sql."""

from pathlib import Path

from internal.data.sql_loader import load_queries
from internal.models.memory_stats import (
    CheckInBucket,
    LevelRecognition,
    LureCell,
    MemoryPlay,
    Recognition,
)

_SQL = load_queries(Path(__file__).parent / "sql")


class MemoryStatsStore:
    def __init__(self, database):
        self._db = database

    # ---- one play ----

    def recognition_play(self, play_id):
        """The play's Recognition, or None if it has no trials."""
        rows = self._fetch("recognition_play", play_id=play_id)
        return Recognition.from_row(rows[0]) if rows else None

    def recognition_levels(self, play_id):
        """A LevelRecognition per attempt with trials, in the order played."""
        return [LevelRecognition.from_row(r) for r in self._fetch("recognition_levels", play_id=play_id)]

    def recognition_cells(self, play_id):
        return [LureCell.from_row(r) for r in self._fetch("recognition_cells", play_id=play_id)]

    # ---- every finished play of a game (the memory-age method) ----

    def norm_plays(self, game_id):
        """A MemoryPlay per finished play of the game, by player then oldest first."""
        return [MemoryPlay.from_row(r) for r in self._fetch("norm_plays", game_id=game_id)]

    def play_cells(self, game_id):
        return [LureCell.from_row(r) for r in self._fetch("play_cells", game_id=game_id)]

    def check_ins(self, game_id):
        return [CheckInBucket(**r) for r in self._fetch("check_ins", game_id=game_id)]

    def _fetch(self, name, **params):
        with self._db.cursor() as cur:
            cur.execute(_SQL[name], params)
            return cur.fetchall()
