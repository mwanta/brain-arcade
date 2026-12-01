"""Lookalikes memory stats: recognition scores (REC, LDI) for a play and its levels, and the
memory-age reading built from them.

The stores get counts from SQL (the recognition_* views in schema.sql). `RecognitionCounts.
from_trials` and `lure_cells` are the same computation in Python, used by the fake store and
checked against the views and frontend/src/games/lookalikes/scoringVectors.json.
"""

from collections import defaultdict
from dataclasses import dataclass, fields
from datetime import datetime
from typing import Optional

from internal.models.fields import int_field, iso, number, parse_fields

PEAK_AGE = 22  # detail memory is modelled as flat up to this age
LAG_BANDS = ("2-5", "6-10", "11-18")
CONFIDENCE = 80  # the reading's range is an 80% interval
NORM_VERSION = "la-norm-0.2"
DEFAULT_TAU = 0.05  # tau_s^2 = 0.0025: day-to-day variance of s until the norm has 10 df
NOTE = "An estimate from a game, not a medical or diagnostic test. Norms are provisional."
# Check-in buckets (from the check_in_factor view) that put a play in context.
CONTEXT_FLAGS = {
    ("sleep", "under_6h"): "short_sleep",
    ("stress", "high"): "high_stress",
    ("caffeine", "3_plus"): "high_caffeine",
}
FACTOR_ORDER = ("sleep", "caffeine", "stress", "exercise")


def lag_band(lag):
    """Lag band of a repeat or lure; lags outside 2-18 go to the nearest band."""
    return LAG_BANDS[0] if lag <= 5 else LAG_BANDS[1] if lag <= 10 else LAG_BANDS[2]


def rate_difference(hits, n, fa, n_fa):
    """hits/n - fa/n_fa, None when either n is 0 (like the SQL function of the same name)."""
    if not n or not n_fa:
        return None
    return hits / n - fa / n_fa


def _rate(k, n):
    return k / n if n else None


@dataclass(frozen=True)
class RecognitionCounts:
    """Answered trials by type and response (timeouts only in `timeouts`). Eligible new trials
    come after the level's opening (trial_number > lag_min)."""

    n_new: int = 0
    n_new_eligible: int = 0
    new_seen: int = 0
    new_lookalike: int = 0
    new_eligible_seen: int = 0
    new_eligible_lookalike: int = 0
    n_repeat: int = 0
    repeat_seen: int = 0
    repeat_lookalike: int = 0
    n_lure: int = 0
    lure_lookalike: int = 0
    timeouts: int = 0

    @classmethod
    def from_trials(cls, trials, lag_min=0):
        """Counts for one level attempt's trials (objects with trial_type, trial_number, response)."""
        c = dict.fromkeys(COUNT_FIELDS, 0)
        for t in trials:
            if t.response is None:
                c["timeouts"] += 1
            elif t.trial_type == "new":
                eligible = t.trial_number > lag_min
                c["n_new"] += 1
                c["n_new_eligible"] += eligible
                if t.response in ("seen", "lookalike"):
                    c[f"new_{t.response}"] += 1
                    c[f"new_eligible_{t.response}"] += eligible
            elif t.trial_type == "repeat":
                c["n_repeat"] += 1
                if t.response in ("seen", "lookalike"):
                    c[f"repeat_{t.response}"] += 1
            elif t.trial_type == "lure":
                c["n_lure"] += 1
                c["lure_lookalike"] += t.response == "lookalike"
        return cls(**c)

    @classmethod
    def from_row(cls, row):
        return cls(**{name: int(row[name] or 0) for name in COUNT_FIELDS})

    def __add__(self, other):
        return RecognitionCounts(
            **{name: getattr(self, name) + getattr(other, name) for name in COUNT_FIELDS}
        )

    @property
    def trials(self):
        """Every trial, answered or not."""
        return self.n_new + self.n_repeat + self.n_lure + self.timeouts

    def to_json(self):
        return {name: getattr(self, name) for name in COUNT_FIELDS}


COUNT_FIELDS = tuple(f.name for f in fields(RecognitionCounts))
RATE_FIELDS = ("rec", "ldi", "rec_all", "ldi_all", "bias")


@dataclass(frozen=True)
class Recognition:
    """Counts plus the standard rates (None when a denominator is 0):
    rec = p(seen|repeat) - p(seen|eligible new), ldi = p(lookalike|lure) - p(lookalike|eligible new),
    rec_all/ldi_all over every new trial, bias = p(lookalike|repeat) - p(lookalike|new)."""

    counts: RecognitionCounts
    rec: Optional[float]
    ldi: Optional[float]
    rec_all: Optional[float]
    ldi_all: Optional[float]
    bias: Optional[float]

    @classmethod
    def from_counts(cls, c):
        return cls(
            c,
            rate_difference(c.repeat_seen, c.n_repeat, c.new_eligible_seen, c.n_new_eligible),
            rate_difference(c.lure_lookalike, c.n_lure, c.new_eligible_lookalike, c.n_new_eligible),
            rate_difference(c.repeat_seen, c.n_repeat, c.new_seen, c.n_new),
            rate_difference(c.lure_lookalike, c.n_lure, c.new_lookalike, c.n_new),
            rate_difference(c.repeat_lookalike, c.n_repeat, c.new_lookalike, c.n_new),
        )

    @classmethod
    def from_row(cls, row):
        """A row of a recognition_* view: counts and the view's own rates."""
        rates = {name: None if row[name] is None else float(row[name]) for name in RATE_FIELDS}
        return cls(RecognitionCounts.from_row(row), **rates)

    def rates_json(self):
        return {name: _round(getattr(self, name), 4) for name in RATE_FIELDS}

    def to_json(self):
        return {**self.rates_json(), "counts": self.counts.to_json()}


@dataclass(frozen=True)
class LevelRecognition:
    attempt_id: int
    level_id: int
    level_number: int
    lag_min: int
    score: Recognition

    @classmethod
    def from_row(cls, row):
        return cls(
            row["attempt_id"],
            row["level_id"],
            row["level_number"],
            int(row["lag_min"]),
            Recognition.from_row(row),
        )

    def to_json(self):
        return {
            "attempt_id": self.attempt_id,
            "level_id": self.level_id,
            "level_number": self.level_number,
            "lag_min": self.lag_min,
            **self.score.to_json(),
        }


@dataclass(frozen=True)
class LureCell:
    """Lure trials of one play in one (similarity bin, lag band) cell. `answered` leaves out
    timeouts; `lookalike` counts correct lure answers."""

    play_id: int
    bin: Optional[int]
    lag_band: str
    lures: int
    answered: int
    lookalike: int

    @classmethod
    def from_row(cls, row):
        return cls(
            row["play_id"],
            row["bin"],
            row["lag_band"],
            int(row["lures"]),
            int(row["answered"]),
            int(row["lookalike"]),
        )


def lure_cells(play_id, trials):
    """LureCells for a play's trials (objects with trial_type, trial_number, ref_trial,
    similarity, response), like the play_cells / recognition_cells queries."""
    cells = defaultdict(lambda: [0, 0, 0])
    for t in trials:
        if t.trial_type != "lure":
            continue
        cell = cells[(t.similarity, lag_band(t.trial_number - t.ref_trial - 1))]
        cell[0] += 1
        cell[1] += t.response is not None
        cell[2] += t.response == "lookalike"
    return [LureCell(play_id, b, band, *counts) for (b, band), counts in sorted(cells.items(), key=_cell_key)]


def _cell_key(item):
    (b, band), _ = item
    return (b if b is not None else 0, LAG_BANDS.index(band))


def rate_rows(cells, by):
    """Answered lures and lookalike answers summed by "bin" or by "lag_band", as
    [{bin|band, answered, lookalike, rate}] (bins ascending, bands in LAG_BANDS order)."""
    sums = defaultdict(lambda: [0, 0])
    for cell in cells:
        key = getattr(cell, by)
        sums[key][0] += cell.answered
        sums[key][1] += cell.lookalike
    order = (lambda k: LAG_BANDS.index(k)) if by == "lag_band" else (lambda k: k if k is not None else 0)
    label = "band" if by == "lag_band" else "bin"
    return [
        {label: key, "answered": n, "lookalike": k, "rate": _round(_rate(k, n), 4)}
        for key, (n, k) in sorted(sums.items(), key=lambda item: order(item[0]))
    ]


@dataclass(frozen=True)
class PlayRecognition:
    """GET /api/game-plays/<play_id>/recognition: the play's scores, each level's, and the
    lookalike rate by similarity bin and lag band."""

    play_id: int
    score: Recognition
    levels: list
    cells: list

    def to_json(self):
        return {
            "play_id": self.play_id,
            **self.score.to_json(),
            "levels": [level.to_json() for level in self.levels],
            "per_bin": rate_rows(self.cells, "bin"),
            "per_lag_band": rate_rows(self.cells, "lag_band"),
        }


# ---- memory age: store rows ---------------------------------------------------


@dataclass(frozen=True)
class MemoryPlay:
    """A finished play of the game: who played it, their age then, its number among that
    player's finished plays of the game (1 = first), and its recognition scores."""

    play_id: int
    player_id: int
    session_id: int
    started_at: datetime
    age: int
    play_number: int
    score: Recognition

    @classmethod
    def from_row(cls, row):
        return cls(
            row["play_id"],
            row["player_id"],
            row["session_id"],
            row["started_at"],
            int(row["age"]),
            int(row["play_number"]),
            Recognition.from_row(row),
        )


@dataclass(frozen=True)
class CheckInBucket:
    """One row of the check_in_factor view."""

    session_id: int
    factor: str
    bucket: str
    bucket_order: int


@dataclass(frozen=True)
class MemoryAgeQuery:
    """?game_id=N (required)."""

    game_id: int

    @classmethod
    def from_args(cls, args):
        values = parse_fields(dict(args), {"game_id": int_field(min_value=1)}, required=("game_id",))
        return cls(values["game_id"])


# ---- memory age: response -----------------------------------------------------


def _round(value, places):
    return None if value is None else round(float(value), places)


@dataclass(frozen=True)
class AgeReading:
    estimate: float
    low: float
    high: float
    at_peak: bool
    clamped: bool

    def to_json(self):
        return {
            "estimate": _round(self.estimate, 1),
            "low": _round(self.low, 1),
            "high": _round(self.high, 1),
            "at_peak": self.at_peak,
            "clamped": self.clamped,
            "confidence": CONFIDENCE,
        }


@dataclass(frozen=True)
class CurrentReading:
    plays_used: int
    ability: float  # mean detail ability of the plays used (logit units)
    detail_score: float  # mean practice-adjusted detail score s of the plays used
    se: float  # of detail_score
    score: Recognition  # rates recomputed from the summed counts of the plays used
    peer_percentile: Optional[float]

    def to_json(self):
        return {
            "plays_used": self.plays_used,
            "ability": _round(self.ability, 4),
            "detail_score": _round(self.detail_score, 4),
            "se": _round(self.se, 4),
            "rec": _round(self.score.rec, 4),
            "ldi": _round(self.score.ldi, 4),
            "peer_percentile": _round(self.peer_percentile, 3),
        }


@dataclass(frozen=True)
class PlaySummary:
    play_id: int
    valid: bool
    flags: tuple
    context: tuple
    score: Recognition
    cells: list

    def to_json(self):
        return {
            "play_id": self.play_id,
            "valid": self.valid,
            "flags": list(self.flags),
            "context": list(self.context),
            "rec": _round(self.score.rec, 4),
            "ldi": _round(self.score.ldi, 4),
            "bias": _round(self.score.bias, 4),
            "timeouts": self.score.counts.timeouts,
            "lure_answers": self.score.counts.n_lure,
            "per_bin": rate_rows(self.cells, "bin"),
        }


@dataclass(frozen=True)
class ChangeReading:
    available: bool = False
    meaningful: bool = False
    direction: Optional[str] = None  # higher | lower, only when meaningful
    delta: Optional[float] = None
    threshold: Optional[float] = None

    def to_json(self):
        return {
            "available": self.available,
            "meaningful": self.meaningful,
            "direction": self.direction,
            "delta": _round(self.delta, 4),
            "threshold": _round(self.threshold, 4),
        }


@dataclass(frozen=True)
class TrendReading:
    direction: Optional[str] = None  # rising | falling | steady; None with < 4 valid plays
    slope_per_play: Optional[float] = None
    se: Optional[float] = None

    def to_json(self):
        return {
            "direction": self.direction,
            "slope_per_play": _round(self.slope_per_play, 4),
            "se": _round(self.se, 4),
        }


@dataclass(frozen=True)
class HistoryEntry:
    play_id: int
    started_at: datetime
    valid: bool
    flags: tuple
    context: tuple
    ability: Optional[float]  # this play's detail ability (logit units)
    detail_score: Optional[float]  # this play's practice-adjusted detail score s
    reading: Optional[AgeReading]  # from this play alone

    def to_json(self):
        r = self.reading
        return {
            "play_id": self.play_id,
            "started_at": iso(self.started_at),
            "valid": self.valid,
            "flags": list(self.flags),
            "context": list(self.context),
            "ability": _round(self.ability, 4),
            "detail_score": _round(self.detail_score, 4),
            "memory_age": _round(r.estimate, 1) if r else None,
            "low": _round(r.low, 1) if r else None,
            "high": _round(r.high, 1) if r else None,
            "at_peak": r.at_peak if r else None,
        }


@dataclass(frozen=True)
class CheckInEffect:
    factor: str
    bucket: str
    players: int
    mean_residual: float

    def to_json(self):
        return {
            "factor": self.factor,
            "bucket": self.bucket,
            "players": self.players,
            "mean_residual": _round(self.mean_residual, 4),
        }


@dataclass(frozen=True)
class NormSummary:
    ready: bool = False
    players: int = 0
    age_min: Optional[int] = None
    age_max: Optional[int] = None
    detail_per_decade: Optional[float] = None  # 10 * b1: the norm curve's slope at age 50
    curvature: Optional[float] = None  # b2 (0 when the fit fell back to a line)
    ability_per_decade: Optional[float] = None  # mean ability regressed on age, per decade
    ldi_per_decade: Optional[float] = None  # raw LDI regressed on age, per decade
    rec_mean: Optional[float] = None
    rec_per_decade: Optional[float] = None
    practice_slope: float = 0.0
    tau: float = DEFAULT_TAU  # SD of day-to-day changes in s, beyond a play's own SE_s
    cells: int = 0  # (bin, lag band) cells with norm data

    def to_json(self):
        return {
            "version": NORM_VERSION,
            "ready": self.ready,
            "players": self.players,
            "age_min": number(self.age_min, places=1),
            "age_max": number(self.age_max, places=1),
            "peak_age": PEAK_AGE,
            "detail_per_decade": _round(self.detail_per_decade, 4),
            "curvature": _round(self.curvature, 6),
            "ability_per_decade": _round(self.ability_per_decade, 4),
            "ldi_per_decade": _round(self.ldi_per_decade, 4),
            "rec_mean": _round(self.rec_mean, 4),
            "rec_per_decade": _round(self.rec_per_decade, 4),
            "practice_slope": _round(self.practice_slope, 4),
            "tau": _round(self.tau, 4),
            "cells": self.cells,
        }


@dataclass(frozen=True)
class MemoryAge:
    """GET /api/players/<player_id>/stats/memory-age?game_id=N. `status` is one of no_plays,
    insufficient_data, norms_not_ready, provisional, ok; the sections that need data the
    status lacks are null (or empty)."""

    status: str
    game_id: int
    real_age: int
    reading: Optional[AgeReading]
    gap: Optional[float]
    gap_band: Optional[str]  # typical | younger | older
    current: Optional[CurrentReading]
    latest_play: Optional[PlaySummary]
    change: ChangeReading
    trend: TrendReading
    history: list
    check_in_effects: list
    norm: NormSummary

    def to_json(self):
        return {
            "status": self.status,
            "game_id": self.game_id,
            "real_age": self.real_age,
            "memory_age": self.reading.to_json() if self.reading else None,
            "gap": _round(self.gap, 1),
            "gap_band": self.gap_band,
            "current": self.current.to_json() if self.current else None,
            "latest_play": self.latest_play.to_json() if self.latest_play else None,
            "change": self.change.to_json(),
            "trend": self.trend.to_json(),
            "history": [h.to_json() for h in self.history],
            "check_in_effects": [e.to_json() for e in self.check_in_effects],
            "norm": self.norm.to_json(),
            "note": NOTE,
        }
