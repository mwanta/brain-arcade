"""Memory-age recovery: simulated players answer with frontend/src/games/lookalikes/
responseModel.json (its `formula`, every number read from the file), their plays go into
the fake store, and the handler's memory age is compared with each player's true age.

Target (spec section 9): the 80% range covers the true age for 75-85% of 400 simulated
players, with |mean(estimate - true age)| <= 2 years. The band is checked on true ages
25-65: the range is floored at 18 and capped at the norm's oldest age, which legitimately
raises coverage at the edges. Test players are drawn from 18-80 until 400 aged 25-65 have a
reading; coverage and bias overall and per age band, and every status (players whose plays
were all invalid end `insufficient_data`), are recorded in the outcome.

Streams are built here from the level table (spec section 1): the right numbers of new,
repeat and lure trials, lure bins and lags in range. As in the real game, a run ends after
the first failed level, which is played to the end. Simulated players have no check-ins.
"""

import json
import math
import random
from datetime import date, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace

import pytest

from internal.data.game_play_store.fake_game_play_store import FakeGamePlayStore
from internal.data.game_store.fake_game_store import FakeGameStore
from internal.data.memory_stats_store.fake_memory_stats_store import FakeMemoryStatsStore
from internal.data.player_store.fake_player_store import FakePlayerStore
from internal.data.repository import Repository
from internal.handlers.memory_stats_handler import MemoryStatsHandler
from internal.models.game import Game
from internal.models.memory_stats import MemoryAgeQuery
from internal.models.player import CreatePlayerRequest

RESPONSE_MODEL = Path(__file__).resolve().parents[3] / "frontend/src/games/lookalikes/responseModel.json"
GAME_ID = 50
NOW = datetime(2026, 12, 1, 12, 0)

# Must match the level table in spec section 1 (update both together).
# (trials, repeats, lures, lag_min, lag_max, lure_bin_min, lure_bin_max, close_lure_count, max_errors)
LEVELS = [
    (20, 4, 4, 2, 5, 5, 5, 4, 3),
    (20, 4, 4, 2, 6, 4, 5, 2, 3),
    (22, 4, 5, 3, 8, 4, 4, 5, 3),
    (22, 4, 5, 3, 9, 3, 4, 2, 3),
    (24, 5, 5, 4, 10, 3, 3, 5, 3),
    (24, 5, 5, 4, 12, 2, 3, 3, 3),
    (26, 5, 6, 5, 13, 2, 2, 6, 3),
    (26, 5, 6, 6, 15, 1, 2, 3, 3),
    (28, 6, 6, 6, 16, 1, 2, 4, 3),
    (28, 6, 6, 7, 18, 1, 1, 6, 3),
]
NORM_PLAYERS, TEST_PLAYERS, PLAYS_EACH = 300, 400, 3
INTERIOR = (25, 65)  # true ages the coverage band is checked on
RECOVERY_SEEDS = (20261201, 1, 2, 3)
AGE_BANDS = ((18, 24), (25, 34), (35, 44), (45, 54), (55, 65), (66, 80))
STREAMS_PER_LEVEL = 40  # each play draws its level streams from this pool


def build_stream(rng, level):
    """[(trial_number, type, ref, bin)]: each source referenced once, lags in [lag_min, lag_max]."""
    n, repeats, lures, lag_min, lag_max, bin_min, bin_max, close, _ = level
    kinds = ["repeat"] * repeats + ["lure"] * lures
    while True:
        rng.shuffle(kinds)
        slots, ok = [None] * (n + 1), True
        lure_count = 0
        for kind in kinds:
            options = [
                (src, src + lag + 1)
                for src in range(1, n + 1)
                for lag in range(lag_min, lag_max + 1)
                if src + lag + 1 <= n and slots[src] is None and slots[src + lag + 1] is None
            ]
            if not options:
                ok = False
                break
            src, target = rng.choice(options)
            similarity = None
            if kind == "lure":
                similarity = bin_min if lure_count < close else bin_max
                lure_count += 1
            slots[src] = ("new", None, None)
            slots[target] = (kind, src, similarity)
        if ok:
            return [(i, *(slots[i] or ("new", None, None))) for i in range(1, n + 1)]


def _clamp(value, block):
    return min(max(value, block["min"]), block["max"])


def simulate_answer(rng, model, kind, similarity, lag, player, play_number, check_in=None):
    """A response from responseModel.json (its `formula`), or None for a timeout. `check_in`
    holds slept_under_6h, stress and exercised; missing answers contribute 0."""
    age, skill = player
    check_in = check_in or {}
    t = model["timeout"]
    if rng.random() < t["base"] + t["perYearFrom20"] * max(0, age - 20):
        return None
    u = rng.random()
    if kind == "new":
        m = model["new"]
        return "seen" if u < m["seen"] else "lookalike" if u < m["seen"] + m["lookalike"] else "new"
    if kind == "repeat":
        m = model["repeat"]
        p_seen = _clamp(
            m["base"]
            + m["lagPenaltyPerStep"] * max(0, lag - m["lagPenaltyFrom"])
            + m["skill"] * (skill - 0.5),
            m,
        )
        if u < p_seen:
            return "seen"
        return "lookalike" if rng.random() < m["otherAnswers"]["lookalike"] else "new"
    m, b = model["lure"], str(similarity)
    age_effect = m["slopeAfterPeak"] * max(0, age - m["peakAge"]) + m["extraSlopeAfter60"] * max(0, age - 60)
    p = (
        m["base"]
        + m["binOffset"][b]
        + m["ageMultByBin"][b] * age_effect
        + m["skill"] * (skill - 0.5)
        + m["lagPenaltyPerStep"] * max(0, lag - m["lagPenaltyFrom"])
        + m["practiceLn"] * math.log(play_number)
        + m["sleptUnder6h"] * bool(check_in.get("slept_under_6h"))
        + (m["stressPerPointFrom3"] * (check_in["stress"] - 3) if check_in.get("stress") is not None else 0)
        + m["exercised"] * bool(check_in.get("exercised"))
    )
    if u < _clamp(p, m):
        return "lookalike"
    return "seen" if rng.random() < m["otherAnswers"]["seen"] else "new"


def simulate_play(rng, model, streams, player, play_number, stop_after_failed_level=True):
    """[(level_number, lag_min, trials)] for one run. Like the real game, a run ends after the
    first level with more than max_errors slips (that level is played to the end)."""
    levels = []
    for number, level in enumerate(LEVELS, start=1):
        trials, slips = [], 0
        for trial_number, kind, ref, similarity in rng.choice(streams[number - 1]):
            lag = None if ref is None else trial_number - ref - 1
            response = simulate_answer(rng, model, kind, similarity, lag, player, play_number)
            correct = response == {"new": "new", "repeat": "seen", "lure": "lookalike"}[kind]
            slips += not correct
            trials.append(
                SimpleNamespace(
                    trial_number=trial_number,
                    trial_type=kind,
                    ref_trial=ref,
                    similarity=similarity,
                    response=response,
                )
            )
        levels.append((number, level[3], trials))
        if stop_after_failed_level and slips > level[8]:
            break
    return levels


class Population:
    """Simulated players in a fake repo; play ids and attempt ids count up."""

    def __init__(self, seed):
        self.rng = random.Random(seed)
        self.model = json.loads(RESPONSE_MODEL.read_text(encoding="utf-8"))
        self.store = FakeMemoryStatsStore()
        self.players = FakePlayerStore()
        self.repo = Repository(
            player_store=self.players,
            game_store=FakeGameStore([Game(GAME_ID, 1, "memory", "Lookalikes", None)]),
            game_play_store=FakeGamePlayStore(),
            memory_stats_store=self.store,
        )
        self.next_play = self.next_attempt = 1
        self.streams = [[build_stream(self.rng, level) for _ in range(STREAMS_PER_LEVEL)] for level in LEVELS]

    def add_player(self, stop_after_failed_level=True):
        """A player with PLAYS_EACH plays, no check-ins (they contribute 0)."""
        age = self.rng.randint(18, 80)
        skill = _clamp(
            self.rng.gauss(self.model["skill"]["mean"], self.model["skill"]["sd"]), self.model["skill"]
        )
        birthday = date(NOW.year - age - 1, 12, 15)  # turned `age` last December
        player = self.players.create(CreatePlayerRequest(f"sim{self.next_play}", birthday))
        for play_number in range(1, PLAYS_EACH + 1):
            play_id = self.next_play
            self.next_play += 1
            started = NOW - timedelta(days=7 * (PLAYS_EACH - play_number) + 1)
            self.store.add_play(play_id, player.player_id, play_id, GAME_ID, started, age)
            for level_number, lag_min, trials in simulate_play(
                self.rng, self.model, self.streams, (age, skill), play_number, stop_after_failed_level
            ):
                self.store.add_level(play_id, self.next_attempt, trials, level_number, level_number, lag_min)
                self.next_attempt += 1
        return player.player_id, age


def run_recovery(seed, stop_after_failed_level=True):
    """NORM_PLAYERS simulated players first, then test players (ages 18-80) read as they
    arrive, until TEST_PLAYERS of them aged 25-65 have a reading. The norm is fitted once, at
    the first reading, from the norm players: the handler's norm cache reuses a norm that
    leaves the requester out, and the frozen timer keeps it fresh."""
    population = Population(seed)
    for _ in range(NORM_PLAYERS):
        population.add_player(stop_after_failed_level)
    handler = MemoryStatsHandler(population.repo, clock=lambda: NOW, timer=lambda: 0.0)
    readings, statuses = [], {}
    while sum(INTERIOR[0] <= age <= INTERIOR[1] for age, _, _ in readings) < TEST_PLAYERS:
        player_id, age = population.add_player(stop_after_failed_level)
        result = handler.memory_age(player_id, MemoryAgeQuery(GAME_ID))
        statuses[result.status] = statuses.get(result.status, 0) + 1
        if result.reading is not None:
            r = result.reading
            readings.append((age, r.low <= age <= r.high, r.estimate - age))

    def summary(lo, hi):
        sub = [(covered, error) for age, covered, error in readings if lo <= age <= hi]
        return {
            "players": len(sub),
            "coverage": round(sum(c for c, _ in sub) / len(sub), 4) if sub else None,
            "bias": round(sum(e for _, e in sub) / len(sub), 2) if sub else None,
        }

    return {
        "statuses": statuses,
        "interior": summary(*INTERIOR),
        "overall": summary(0, 200),
        "bands": {f"{lo}-{hi}": summary(lo, hi) for lo, hi in AGE_BANDS},
        "norm": result.norm,
    }


@pytest.fixture(scope="module")
def outcome():
    if not RESPONSE_MODEL.exists():
        pytest.skip("responseModel.json not found")
    # One seed gives coverage within about +-4 points of its true value, so coverage and bias are
    # judged on the pooled interior players of several independent seeds.
    results = [run_recovery(seed=seed) for seed in RECOVERY_SEEDS]
    result = results[0]
    result["pooled"] = {
        "coverage": sum(r["interior"]["coverage"] for r in results) / len(results),
        "bias": sum(r["interior"]["bias"] for r in results) / len(results),
        "per_seed": [(r["interior"]["coverage"], r["interior"]["bias"]) for r in results],
    }
    print(
        f"\nmemory-age recovery: pooled interior {result['pooled']} overall (first seed) {result['overall']}"
    )
    for band, numbers in result["bands"].items():
        print(f"  ages {band}: {numbers}")
    return result


def test_simulated_players_get_readings_from_a_ready_norm(outcome):
    assert set(outcome["statuses"]) <= {"ok", "provisional", "insufficient_data"}, outcome
    assert outcome["interior"]["players"] == TEST_PLAYERS, outcome
    norm = outcome["norm"]
    assert norm.ready and norm.players >= 0.95 * NORM_PLAYERS, outcome  # a few have no valid play
    assert norm.detail_per_decade < 0 and norm.ability_per_decade < 0 and norm.ldi_per_decade < 0, outcome
    assert abs(norm.rec_per_decade) < 0.01, outcome


def test_80_percent_range_covers_the_true_age_75_to_85_percent_of_the_time(outcome):
    # Spec target, judged on the pooled interior (25-65) players of RECOVERY_SEEDS.
    assert 0.75 <= outcome["pooled"]["coverage"] <= 0.85, outcome["pooled"]


def test_readings_are_unbiased_within_2_years(outcome):
    assert abs(outcome["pooled"]["bias"]) <= 2, outcome["pooled"]  # the edges are biased by the clamps


def test_norm_curve_is_on_the_detail_score_scale(outcome):
    norm = outcome["norm"]
    assert -0.06 < norm.detail_per_decade < -0.02, outcome  # s falls ~0.04 per decade
    assert abs(norm.curvature) < 1e-3, outcome
