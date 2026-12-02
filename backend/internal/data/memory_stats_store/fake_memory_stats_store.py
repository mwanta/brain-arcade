"""In-memory MemoryStatsStore with the same query methods, used by handler and route tests.

Tests describe plays with `add_play`, each level attempt's trials with `add_level` and
check-ins with `add_check_in`. Counts and cells are computed with the same Python functions
(models/memory_stats.py) that the SQL views are checked against. Derived rows are cached
per play and per player, so tests can add thousands of plays cheaply.
"""

from collections import defaultdict
from dataclasses import dataclass, field

from internal.models.memory_stats import (
    LAG_BANDS,
    CheckInBucket,
    LevelRecognition,
    LureCell,
    MemoryPlay,
    Recognition,
    RecognitionCounts,
    lure_cells,
)


@dataclass
class _Play:
    play_id: int
    player_id: int
    session_id: int
    game_id: int
    started_at: object
    age: int
    finished: bool
    counts: RecognitionCounts = field(default_factory=RecognitionCounts)
    totals: dict = field(default_factory=dict)  # (bin, lag_band) -> [lures, answered, lookalike]
    levels: int = 0
    _score: Recognition = None
    _cells: list = None

    @property
    def score(self):
        if self._score is None:
            self._score = Recognition.from_counts(self.counts)
        return self._score

    @property
    def cells(self):
        if self._cells is None:
            self._cells = [
                LureCell(self.play_id, b, band, *counts)
                for (b, band), counts in sorted(self.totals.items(), key=lambda kv: _cell_order(*kv[0]))
            ]
        return self._cells


class FakeMemoryStatsStore:
    def __init__(self):
        self._plays = {}
        self._by_player = defaultdict(list)  # player_id -> [_Play]
        self._levels = defaultdict(list)  # play_id -> [LevelRecognition]
        self._buckets = {}  # session_id -> [CheckInBucket]
        self._rows = {}  # (game_id, player_id) -> cached [MemoryPlay]

    # ---- test setup ----

    def add_play(self, play_id, player_id, session_id, game_id, started_at, age, finished=True):
        play = _Play(play_id, player_id, session_id, game_id, started_at, age, finished)
        self._plays[play_id] = play
        self._by_player[player_id].append(play)
        self._rows.pop((game_id, player_id), None)

    def add_level(self, play_id, attempt_id, trials, level_id=None, level_number=1, lag_min=0):
        """Adds one level attempt's trials (objects with the Trial fields) to a play."""
        play = self._plays[play_id]
        counts = RecognitionCounts.from_trials(trials, lag_min)
        self._levels[play_id].append(
            LevelRecognition(attempt_id, level_id, level_number, lag_min, Recognition.from_counts(counts))
        )
        play.counts, play.levels = play.counts + counts, play.levels + 1
        for cell in lure_cells(play_id, trials):
            total = play.totals.setdefault((cell.bin, cell.lag_band), [0, 0, 0])
            total[0] += cell.lures
            total[1] += cell.answered
            total[2] += cell.lookalike
        play._score = play._cells = None
        self._rows.pop((play.game_id, play.player_id), None)

    def add_check_in(
        self, session_id, hours_slept=None, caffeine_drinks=None, stress_level=None, exercised=None
    ):
        """Buckets as the check_in_factor view sorts them."""
        rows = []
        if hours_slept is not None:
            rows.append(
                ("sleep", *_bucket(hours_slept < 6, hours_slept < 8, "under_6h", "6_to_8h", "8h_plus"))
            )
        if caffeine_drinks is not None:
            rows.append(
                ("caffeine", *_bucket(caffeine_drinks == 0, caffeine_drinks <= 2, "none", "1_to_2", "3_plus"))
            )
        if stress_level is not None:
            rows.append(("stress", *_bucket(stress_level <= 2, stress_level == 3, "low", "medium", "high")))
        if exercised is not None:
            rows.append(("exercise", "exercised", 2) if exercised else ("exercise", "did_not_exercise", 1))
        self._buckets[session_id] = [CheckInBucket(session_id, *row) for row in rows]

    # ---- one play ----

    def recognition_play(self, play_id):
        play = self._plays.get(play_id)
        return play.score if play and play.levels else None

    def recognition_levels(self, play_id):
        return list(self._levels.get(play_id, []))

    def recognition_cells(self, play_id):
        play = self._plays.get(play_id)
        return list(play.cells) if play else []

    # ---- every finished play of a game ----

    def norm_plays(self, game_id):
        return [row for player_id in sorted(self._by_player) for row in self._player_rows(game_id, player_id)]

    def play_cells(self, game_id):
        return [cell for p in self._finished(game_id) for cell in p.cells]

    def check_ins(self, game_id):
        sessions = sorted({p.session_id for p in self._finished(game_id)})
        return [b for s in sessions for b in self._buckets.get(s, [])]

    def _player_rows(self, game_id, player_id):
        key = (game_id, player_id)
        if key not in self._rows:
            plays = sorted(
                (p for p in self._by_player[player_id] if p.game_id == game_id and p.finished),
                key=lambda p: (p.started_at, p.play_id),
            )
            self._rows[key] = [
                MemoryPlay(p.play_id, p.player_id, p.session_id, p.started_at, p.age, number, p.score)
                for number, p in enumerate(plays, start=1)
            ]
        return self._rows[key]

    def _finished(self, game_id):
        return [p for p in self._plays.values() if p.game_id == game_id and p.finished]


def _bucket(first, second, low, middle, high):
    """(bucket, bucket_order) for a three-way split."""
    return (low, 1) if first else (middle, 2) if second else (high, 3)


def _cell_order(b, band):
    return (b if b is not None else 0, LAG_BANDS.index(band))
