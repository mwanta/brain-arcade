import json
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace

import pytest

from internal.errors import ValidationError
from internal.models.memory_stats import (
    AgeReading,
    HistoryEntry,
    LureCell,
    MemoryAgeQuery,
    PlayRecognition,
    Recognition,
    RecognitionCounts,
    lag_band,
    lure_cells,
    rate_difference,
    rate_rows,
)
from internal.models.trial import RecordTrialsRequest
from internal.models.trial_test import level_rows, row

# Shared with the frontend's Jest tests (lane B writes it): rows plus expected rates.
SCORING_VECTORS = Path(__file__).resolve().parents[3] / "frontend/src/games/lookalikes/scoringVectors.json"
EXPECTED_KEYS = {"rec": "rec", "ldi": "ldi", "recAll": "rec_all", "ldiAll": "ldi_all", "bias": "bias"}
RATES = ("rec", "ldi", "rec_all", "ldi_all", "bias")


def load_scoring_vectors():
    """[(name, lag_min, rows, {rate: expected})], or pytest.skip while the file is missing."""
    if not SCORING_VECTORS.exists():
        pytest.skip(f"{SCORING_VECTORS.name} not written yet (frontend lane B owns it)")
    cases = json.loads(SCORING_VECTORS.read_text(encoding="utf-8"))
    cases = cases["cases"] if isinstance(cases, dict) else cases
    return [
        (
            case["name"],
            int(case.get("lagMin", case.get("lag_min", 0))),
            case["trials"],
            {
                EXPECTED_KEYS.get(k, k): v
                for k, v in case["expected"].items()
                if EXPECTED_KEYS.get(k, k) in RATES
            },
        )
        for case in cases
    ]


def assert_rates(score, expected, context=""):
    for name, want in expected.items():
        got = getattr(score, name)
        if want is None:
            assert got is None, f"{context} {name}: expected null, got {got}"
        else:
            assert got == pytest.approx(want, abs=1e-9), f"{context} {name}"


def trials(rows):
    return [SimpleNamespace(**r) for r in rows]


def test_rate_difference_and_lag_band():
    assert rate_difference(3, 4, 1, 4) == 0.5
    assert rate_difference(1, 0, 1, 2) is None and rate_difference(1, 2, 0, 0) is None
    assert [lag_band(lag) for lag in (0, 2, 5, 6, 10, 11, 18, 25)] == [
        "2-5",
        "2-5",
        "2-5",
        "6-10",
        "6-10",
        "11-18",
        "11-18",
        "11-18",
    ]


def test_counts_from_trials_use_answered_trials_and_eligibility():
    rows = [
        row(1, response="lookalike"),  # opening (lag_min 2): counts in rec_all/ldi_all only
        row(2),
        row(3, response="seen"),
        row(4, "repeat", ref=1),
        row(5, "lure", "seen", ref=2, similarity=4),
        row(6, response=None),  # timeout
        row(7, "lure", ref=3, similarity=1),
        row(8, "repeat", "lookalike", ref=6),
    ]
    counts = RecognitionCounts.from_trials(trials(rows), lag_min=2)
    assert counts == RecognitionCounts(
        n_new=3,
        n_new_eligible=1,
        new_seen=1,
        new_lookalike=1,
        new_eligible_seen=1,
        new_eligible_lookalike=0,
        n_repeat=2,
        repeat_seen=1,
        repeat_lookalike=1,
        n_lure=2,
        lure_lookalike=1,
        timeouts=1,
    )
    assert counts.trials == 8
    score = Recognition.from_counts(counts)
    assert score.rec == pytest.approx(0.5 - 1.0)
    assert score.ldi == pytest.approx(0.5 - 0.0)
    assert score.rec_all == pytest.approx(0.5 - 1 / 3)
    assert score.ldi_all == pytest.approx(0.5 - 1 / 3)
    assert score.bias == pytest.approx(0.5 - 1 / 3)


def test_rates_are_null_without_a_denominator():
    only_new = Recognition.from_counts(RecognitionCounts.from_trials(trials([row(1), row(2)])))
    assert (only_new.rec, only_new.ldi, only_new.bias) == (None, None, None)
    assert Recognition.from_counts(RecognitionCounts()).to_json()["rec"] is None


def test_counts_add_and_round_trip_through_a_row():
    a = RecognitionCounts.from_trials(trials(level_rows()))
    total = a + a
    assert total.n_new == 2 * a.n_new and total.timeouts == 2
    row_dict = {**total.to_json(), "rec": 0.25, "ldi": None, "rec_all": 0.5, "ldi_all": 1, "bias": 0}
    score = Recognition.from_row(row_dict)
    assert score.counts == total and (score.rec, score.ldi, score.ldi_all) == (0.25, None, 1.0)


def test_lure_cells_and_rate_rows():
    rows = [row(n) for n in range(1, 4)] + [
        row(4, "lure", ref=1, similarity=5),  # lag 2
        row(5, "lure", "seen", ref=2, similarity=5),  # lag 2
        row(9, "lure", None, ref=3, similarity=2),  # lag 5, timeout
    ]
    rows[-1]["onset_ms"] = 20000
    cells = lure_cells(7, trials(rows))
    assert cells == [LureCell(7, 2, "2-5", 1, 0, 0), LureCell(7, 5, "2-5", 2, 2, 1)]
    more = cells + [LureCell(7, 5, "11-18", 3, 3, 3)]
    assert rate_rows(more, "bin") == [
        {"bin": 2, "answered": 0, "lookalike": 0, "rate": None},
        {"bin": 5, "answered": 5, "lookalike": 4, "rate": 0.8},
    ]
    assert rate_rows(more, "lag_band") == [
        {"band": "2-5", "answered": 2, "lookalike": 1, "rate": 0.5},
        {"band": "11-18", "answered": 3, "lookalike": 3, "rate": 1.0},
    ]


def test_play_recognition_to_json():
    score = Recognition.from_counts(RecognitionCounts.from_trials(trials(level_rows())))
    body = PlayRecognition(4, score, [], lure_cells(4, trials(level_rows()))).to_json()
    assert set(body) == {"play_id", *RATES, "counts", "levels", "per_bin", "per_lag_band"}
    assert body["counts"]["n_lure"] == 1 and body["counts"]["timeouts"] == 1
    assert body["per_bin"] == [{"bin": 3, "answered": 1, "lookalike": 1, "rate": 1.0}]


def test_age_reading_json_rounds_and_states_confidence():
    reading = AgeReading(27.44, 18.0, 39.06, False, False).to_json()
    assert reading == {
        "estimate": 27.4,
        "low": 18.0,
        "high": 39.1,
        "at_peak": False,
        "clamped": False,
        "confidence": 80,
    }


def test_memory_age_query_needs_a_game_id():
    assert MemoryAgeQuery.from_args({"game_id": "50"}) == MemoryAgeQuery(50)
    for args in ({}, {"game_id": "x"}, {"game_id": "0"}):
        with pytest.raises(ValidationError):
            MemoryAgeQuery.from_args(args)


def test_history_dates_are_iso():
    entry = HistoryEntry(
        1, datetime(2026, 11, 30, 9, 5), True, (), ("short_sleep",), 0.1, 0.7, None
    ).to_json()
    assert entry["started_at"] == "2026-11-30T09:05:00.000" and entry["memory_age"] is None


def test_scoring_vectors_match_the_python_rates():
    for name, lag_min, rows, expected in load_scoring_vectors():
        RecordTrialsRequest.parse({"trials": rows})  # every vector is a valid backend payload
        score = Recognition.from_counts(RecognitionCounts.from_trials(trials(rows), lag_min))
        assert_rates(score, expected, name)
