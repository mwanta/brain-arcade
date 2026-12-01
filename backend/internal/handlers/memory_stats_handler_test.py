"""MemoryStatsHandler on synthetic plays with known detail abilities.

Each synthetic play has 99 answered eligible new trials (9 answered lookalike), 20 repeats
and, by default, LURES answered lures in one cell (bin 5, lag 2-5) with k = LURES*sigmoid(L)
lookalike answers. With that many lures the prior barely matters, so a play's ability is
the cell difficulty plus L, and the default norm puts L on the line 1.5 - 0.02*(age - 22):
an ability slope of -0.2 per decade. With one known cell the reference cell falls back to it,
so a play's detail score is sigmoid(L).
"""

import math
from datetime import date, datetime, timedelta
from types import SimpleNamespace

import pytest

from internal.data.game_play_store.fake_game_play_store import FakeGamePlayStore
from internal.data.game_store.fake_game_store import FakeGameStore
from internal.data.memory_stats_store.fake_memory_stats_store import FakeMemoryStatsStore
from internal.data.player_store.fake_player_store import FakePlayerStore
from internal.data.repository import Repository
from internal.errors import NotFoundError
from internal.handlers.memory_stats_handler import (
    PRIOR_VARIANCE,
    REFERENCE_CELL,
    MemoryStatsHandler,
    _ability,
    _detail_score,
    _Difficulties,
    _norm_curve,
    _polyfit,
    _solve_age,
)
from internal.models.game import Game
from internal.models.memory_stats import MemoryAgeQuery, Recognition, RecognitionCounts
from internal.models.memory_stats_test import assert_rates, load_scoring_vectors, trials
from internal.models.player import CreatePlayerRequest
from internal.models.trial_test import level_rows

GAME = 50
NOW = datetime(2026, 12, 1, 12, 0)
LAGS = {"2-5": 3, "6-10": 8, "11-18": 14}
LURES = 999
CELL = (5, "2-5")


def line(age):
    """The norm's lookalike logit at an age."""
    return 1.5 - 0.02 * (max(age, 22) - 22)


def sigmoid(x):
    return 1 / (1 + math.exp(-x))


def detail(k, difficulty):
    """(s, SE_s) of a play with k lookalike answers out of LURES in CELL."""
    theta, se = _ability([(CELL, LURES, k)], difficulty)
    return _detail_score(theta, se, difficulty(REFERENCE_CELL))


def k_for(logit, n=LURES):
    """Lookalike answers out of n lures for a lookalike logit."""
    return round(n / (1 + math.exp(-logit)))


def synthetic_trials(lures, new=(99, 9, 2), repeats=(20, 18, 1), timeouts=0):
    """new = (answered, lookalike, seen); repeats = (answered, seen, lookalike);
    lures = {(bin, band): (answered, lookalike)}."""
    out = []

    def add(kind, response, ref=None, similarity=None):
        out.append(
            SimpleNamespace(
                trial_number=len(out) + 1,
                trial_type=kind,
                response=response,
                ref_trial=ref,
                similarity=similarity,
            )
        )

    answered, lookalike, seen = new
    for i in range(answered):
        add("new", "lookalike" if i < lookalike else "seen" if i < lookalike + seen else "new")
    answered, seen, lookalike = repeats
    for i in range(answered):
        add("repeat", "seen" if i < seen else "lookalike" if i < seen + lookalike else "new", ref=1)
    for (similarity, band), (answered, k) in lures.items():
        for i in range(answered):
            number = len(out) + 1
            add("lure", "lookalike" if i < k else "seen", ref=number - 1 - LAGS[band], similarity=similarity)
    for _ in range(timeouts):
        add("new", None)
    return out


class World:
    def __init__(self):
        self.players = FakePlayerStore()
        self.store = FakeMemoryStatsStore()
        self.plays = FakeGamePlayStore()
        self.repo = Repository(
            player_store=self.players,
            game_store=FakeGameStore([Game(GAME, 1, "memory", "Lookalikes", None)]),
            game_play_store=self.plays,
            memory_stats_store=self.store,
        )
        self.now = 0.0
        self.handler = MemoryStatsHandler(self.repo, clock=lambda: NOW, timer=lambda: self.now)
        self._next_play = 1

    def player(self, age):
        birthday = date(NOW.year - age, 6, 1)
        return self.players.create(
            CreatePlayerRequest(f"p{len(self.players.list_all()) + 1}", birthday)
        ).player_id

    def play(self, player_id, age, logit=None, days_ago=1, cells=None, check_in=None, **trial_kwargs):
        """One finished play; by default LURES lures in CELL at `logit` (the line's at that age)."""
        play_id = self._next_play
        self._next_play += 1
        self.store.add_play(
            play_id, player_id, play_id, GAME, NOW - timedelta(days=days_ago, minutes=play_id), age
        )
        if cells is None:
            cells = {CELL: (LURES, k_for(line(age) if logit is None else logit))}
        self.store.add_level(play_id, play_id, synthetic_trials(cells, **trial_kwargs))
        if check_in:
            self.store.add_check_in(play_id, **check_in)
        return play_id

    def norm(self, players=30, plays=1):
        """`players` other players aged 22-80, on the line."""
        for i in range(players):
            age = 22 + round(58 * i / max(players - 1, 1))
            pid = self.player(age)
            for n in range(plays):
                self.play(pid, age, days_ago=10 * (plays - n))
        return self

    def read(self, player_id):
        return self.handler.memory_age(player_id, MemoryAgeQuery(GAME))


@pytest.fixture
def world():
    return World()


# ---- the ability model ------------------------------------------------------------------


def bisect_ability(cells):
    """Independent check: root of the MAP score equation by bisection."""

    def score(theta):
        return sum(k - n / (1 + math.exp(-(theta - b))) for b, n, k in cells) - theta / PRIOR_VARIANCE

    lo, hi = -20.0, 20.0
    for _ in range(200):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if score(mid) > 0 else (lo, mid)
    return (lo + hi) / 2


def fixed(**difficulties):
    return lambda key: difficulties[key[1]]


def test_ability_on_hand_computed_cases():
    theta, se = _ability([(("x", "a"), 10, 5)], fixed(a=0.0))  # half right at b = 0: theta = 0
    assert theta == 0 and se == pytest.approx(1 / math.sqrt(10 * 0.25 + 1 / 2.25))

    cells = [(0.5, 10, 7), (-1.0, 6, 5)]
    theta, se = _ability([(("x", "a"), 10, 7), (("x", "b"), 6, 5)], fixed(a=0.5, b=-1.0))
    assert theta == pytest.approx(bisect_ability(cells), abs=1e-9)
    p_a, p_b = 1 / (1 + math.exp(-(theta - 0.5))), 1 / (1 + math.exp(-(theta + 1.0)))
    assert se == pytest.approx(1 / math.sqrt(10 * p_a * (1 - p_a) + 6 * p_b * (1 - p_b) + 1 / 2.25))
    assert _ability([], fixed()) == (None, None)


@pytest.mark.parametrize("n, k", [(30, 30), (10_000, 10_000), (30, 0)])
def test_perfect_and_zero_scores_stay_finite(n, k):
    theta, se = _ability([(("x", "a"), n, k)], fixed(a=0.0))
    assert math.isfinite(theta) and math.isfinite(se) and se > 0
    assert (theta > 0) == (k == n)
    assert theta == pytest.approx(bisect_ability([(0.0, n, k)]), abs=1e-6)


def test_cell_difficulty_fallbacks():
    difficulty = _Difficulties({(5, "2-5"): [99, 89], (5, "6-10"): [1, 0], (3, "2-5"): [50, 25]})
    b52, b56, b32 = -math.log(89.5 / 10.5), -math.log(0.5 / 1.5), 0.0
    assert difficulty((5, "2-5")) == pytest.approx(b52) and difficulty((3, "2-5")) == pytest.approx(b32)
    assert difficulty((5, "6-10")) == pytest.approx(b56)
    assert difficulty((5, "11-18")) == pytest.approx((99 * b52 + 1 * b56) / 100)  # same bin, n-weighted
    assert difficulty((1, "2-5")) == pytest.approx((99 * b52 + b56 + 50 * b32) / 150)  # overall
    assert _Difficulties({})((2, "6-10")) == 0.0


# ---- the norm curve and its inversion ---------------------------------------------------


def curve_points(f, ages=range(22, 81, 2)):
    return list(ages), [f(a) for a in ages]


def test_quadratic_is_kept_when_it_falls_at_both_ends():
    xs, ys = curve_points(lambda a: 0.8 - 0.004 * (a - 50) + 0.00005 * (a - 50) ** 2)
    fit = _norm_curve(xs, ys, 80)
    assert len(fit.coef) == 3
    assert fit.coef == pytest.approx((0.8, -0.004, 0.00005), abs=1e-9)
    assert fit.b1 == pytest.approx(-0.004) and fit.b2 == pytest.approx(0.00005)
    assert fit.slope(22) < 0 and fit.slope(80) < 0


def test_quadratic_falls_back_to_a_line_when_the_slope_turns_up():
    # Convex enough that the fitted slope is >= 0 at the oldest age: use the line instead.
    xs, ys = curve_points(lambda a: 0.7 - 0.001 * (a - 50) + 0.0004 * (a - 50) ** 2)
    assert _polyfit(xs, ys, 3).slope(80) > 0
    fit = _norm_curve(xs, ys, 80)
    assert len(fit.coef) == 2 and fit.b2 == 0.0
    line_fit = _polyfit(xs, ys, 2)
    assert fit.coef == line_fit.coef and fit.at(60) == pytest.approx(line_fit.at(60))
    # and when it fails to fall at the young end
    xs, ys = curve_points(lambda a: 0.7 - 0.01 * (a - 50) - 0.0004 * (a - 50) ** 2)
    assert _polyfit(xs, ys, 3).slope(22) > 0
    assert len(_norm_curve(xs, ys, 80).coef) == 2


def test_curve_covariance_gives_the_fitted_variance():
    xs, ys = curve_points(lambda a: 0.8 - 0.004 * (a - 50) + 0.00005 * (a - 50) ** 2)
    ys = [y + (0.01 if i % 2 else -0.01) for i, y in enumerate(ys)]
    fit = _polyfit(xs, ys, 3)
    g = fit.basis(40)
    manual = sum(g[i] * fit.cov[i][j] * g[j] for i in range(3) for j in range(3))
    assert fit.variance_at(40) == pytest.approx(manual) and manual > 0
    assert fit.variance_at(50) == pytest.approx(fit.cov[0][0])  # at the centre only the intercept


@pytest.mark.parametrize("terms", [2, 3])
def test_inversion_by_bisection_recovers_the_age(terms):
    extra = 0.00005 if terms == 3 else 0
    xs, ys = curve_points(lambda a: 0.85 - 0.004 * (a - 22) + extra * (a - 50) ** 2)
    fit = _polyfit(xs, ys, terms)
    for age in (23.0, 35.5, 50.0, 64.25, 79.0):
        m, at_peak, below = _solve_age(fit, fit.at(age), 80)
        assert m == pytest.approx(age, abs=1e-6) and not at_peak and not below


def test_inversion_clamps_at_the_ends():
    xs, ys = curve_points(lambda a: 0.85 - 0.004 * (a - 22))
    fit = _polyfit(xs, ys, 2)
    assert _solve_age(fit, fit.at(22) + 0.01, 80) == (22.0, True, False)
    assert _solve_age(fit, fit.at(22), 80) == (22.0, True, False)
    assert _solve_age(fit, fit.at(80) - 0.01, 80) == (80.0, False, True)


def test_range_width_is_the_se_through_the_curve_slope(world):
    world.norm()
    me = world.player(50)
    for days in (3, 2, 1):
        world.play(me, 50, days_ago=days)
    result = world.read(me)
    norm = world.handler._norm_cache[GAME][1]
    m = result.reading.estimate
    se_m = math.sqrt(result.current.se**2 + norm.fit.variance_at(m)) / abs(norm.fit.slope(m))
    assert result.reading.high - result.reading.low == pytest.approx(2 * 1.2816 * se_m, abs=1e-6)


# ---- the reading --------------------------------------------------------------------------


def test_known_line_reads_the_age_back(world):
    world.norm()
    me = world.player(50)
    for days in (30, 20, 10):
        world.play(me, 50, days_ago=days)
    result = world.read(me)
    assert result.status == "ok" and result.real_age == 50
    assert result.reading.estimate == pytest.approx(50, abs=0.5)
    assert result.reading.low < 50 < result.reading.high and result.gap_band == "typical"
    assert result.gap == pytest.approx(0, abs=0.5)
    assert result.current.plays_used == 3
    assert result.current.peer_percentile == pytest.approx(0.5, abs=0.02)
    assert result.norm.players == 30 and result.norm.ready and result.norm.cells == 1
    assert result.norm.ability_per_decade == pytest.approx(-0.2, abs=0.005)
    assert (result.norm.age_min, result.norm.age_max) == (22, 80)
    body = result.to_json()
    assert body["memory_age"]["confidence"] == 80 and "ability" in body["current"]
    assert {"detail_score", "se"} <= set(body["current"])
    assert body["norm"]["version"] == "la-norm-0.2"
    assert {"detail_per_decade", "curvature"} <= set(body["norm"])
    assert {"ability_per_decade", "ldi_per_decade", "cells", "tau"} <= set(body["norm"])


def test_range_narrows_with_more_plays(world):
    world.norm()
    widths = []
    for plays in (1, 3, 5):
        me = world.player(46)
        for n in range(plays):
            world.play(me, 46, days_ago=plays - n)
        reading = world.read(me).reading
        widths.append(reading.high - reading.low)
    assert widths[0] > widths[1] > widths[2] > 0


def test_younger_and_older_bands(world):
    world.norm()
    young = world.player(60)
    for days in (3, 2, 1):
        world.play(young, 60, logit=line(30), days_ago=days)
    old = world.player(30)
    for days in (3, 2, 1):
        world.play(old, 30, logit=line(66), days_ago=days)
    assert world.read(young).gap_band == "younger" and world.read(young).gap < 0
    assert world.read(old).gap_band == "older" and world.read(old).gap > 0


def test_peak_and_clamping(world):
    world.norm()
    sharp = world.player(40)
    world.play(sharp, 40, logit=1.8)
    reading = world.read(sharp).reading
    assert reading.at_peak and reading.estimate == 22 and reading.low == 18 and not reading.clamped

    far = world.player(70)
    world.play(far, 70, logit=-1.5)
    reading = world.read(far).reading
    assert reading.clamped and reading.estimate == reading.high == 80 and reading.low <= 80


def test_statuses(world):
    nobody = world.player(30)
    assert world.read(nobody).status == "no_plays"
    world.norm(players=10)
    world.now = 100.0  # let the (empty) cached norm expire
    me = world.player(36)
    world.play(me, 36, repeats=(20, 6, 1))  # REC = 0.3 - 0.02: low_rec
    result = world.read(me)
    assert result.status == "insufficient_data" and result.current is None and result.reading is None
    assert result.latest_play.flags == ("low_rec",) and result.latest_play.valid is False

    world.play(me, 36)
    result = world.read(me)
    assert result.status == "norms_not_ready" and not result.norm.ready and result.norm.players == 10
    assert result.current.ability is not None and result.reading is None
    assert result.current.peer_percentile is None and result.history[1].reading is None

    fresh = World().norm(players=20)
    me = fresh.player(36)
    fresh.play(me, 36, days_ago=2)
    assert fresh.read(me).status == "provisional"
    fresh.play(me, 36, days_ago=1)
    assert fresh.read(me).status == "provisional"
    fresh.play(me, 36)
    assert fresh.read(me).status == "ok"


@pytest.mark.parametrize(
    "kwargs, flag",
    [
        ({"repeats": (20, 8, 1)}, "low_rec"),  # REC = 8/20 - 2/99 < 0.40
        ({"repeats": (20, 10, 9), "new": (99, 2, 2)}, "bias"),  # 9/20 - 2/99 > 0.30
        ({"new": (99, 30, 2)}, "bias"),  # p(lookalike | eligible new) = 30/99 > 0.25
        ({"timeouts": 250}, "timeouts"),
        ({"cells": {CELL: (9, 8)}}, "few_lures"),
    ],
)
def test_validity_flags_keep_a_play_out_of_the_reading(world, kwargs, flag):
    world.norm()
    me = world.player(40)
    world.play(me, 40, days_ago=2)
    world.play(me, 40, **kwargs)
    result = world.read(me)
    assert result.latest_play.flags == (flag,) and not result.latest_play.valid
    assert result.current.plays_used == 1
    assert [h.valid for h in result.history] == [True, False]


def test_plays_older_than_180_days_leave_the_reading(world):
    world.norm()
    me = world.player(40)
    world.play(me, 40, logit=line(70), days_ago=200)
    world.play(me, 40, logit=line(40), days_ago=5)
    result = world.read(me)
    assert result.current.plays_used == 1 and result.reading.estimate == pytest.approx(40, abs=0.5)
    assert len(result.history) == 2 and result.history[0].reading.estimate == pytest.approx(70, abs=0.5)


def test_change_is_flagged_beyond_normal_variation(world):
    world.norm()
    me = world.player(50)
    for days in (50, 40, 30):
        world.play(me, 50, days_ago=days)
    world.play(me, 50, logit=line(50) + 0.6, days_ago=20)
    world.play(me, 50, logit=line(50) + 0.5, days_ago=10)
    change = world.read(me).change
    assert change.available and change.meaningful and change.direction == "higher"
    expected = sigmoid(line(50) + 0.55) - sigmoid(line(50))  # on the detail-score scale
    assert change.delta == pytest.approx(expected, abs=0.01) and 0 < change.threshold < change.delta

    steady = world.player(50)
    for days in (50, 40, 30, 20, 10):
        world.play(steady, 50, logit=line(50) + (0.05 if days == 10 else 0), days_ago=days)
    change = world.read(steady).change
    assert change.available and not change.meaningful and change.direction is None

    few = world.player(50)
    for days in (40, 30, 20, 10):
        world.play(few, 50, days_ago=days)
    assert world.read(few).change.available is False


def test_change_baseline_skips_plays_with_context(world):
    world.norm()
    me = world.player(50)
    world.play(me, 50, days_ago=60, check_in={"hours_slept": 5})
    for days in (50, 40, 30, 20):
        world.play(me, 50, days_ago=days)
    result = world.read(me)
    assert result.history[0].context == ("short_sleep",) and result.history[0].valid
    assert result.change.available is False  # baseline (plays 2-4) overlaps the last two plays
    world.play(me, 50, logit=line(50) - 0.6, days_ago=10)
    world.play(me, 50, logit=line(50) - 0.6, days_ago=5)
    change = world.read(me).change
    assert change.available and change.meaningful and change.direction == "lower"


def test_trend(world):
    world.norm()
    rising = world.player(50)
    for i, days in enumerate((40, 30, 20, 10)):
        world.play(rising, 50, logit=line(50) + 0.2 * i, days_ago=days)
    trend = world.read(rising).trend
    assert trend.direction == "rising"
    scores = [sigmoid(line(50) + 0.2 * i) for i in range(4)]  # OLS slope of s on play index
    ols = sum((i - 1.5) * s for i, s in enumerate(scores)) / 5
    assert trend.slope_per_play == pytest.approx(ols, abs=0.003)

    flat = world.player(50)
    for i, days in enumerate((40, 30, 20, 10)):
        world.play(flat, 50, logit=line(50) + (0.03 if i % 2 else 0), days_ago=days)
    assert world.read(flat).trend.direction == "steady"

    short = world.player(50)
    world.play(short, 50)
    assert world.read(short).trend.direction is None


def test_history_latest_play_and_context(world):
    world.norm()
    me = world.player(40)
    world.play(me, 40, days_ago=3)
    world.play(
        me,
        40,
        cells={(5, "2-5"): (6, 6), (4, "6-10"): (8, 4)},
        check_in={"hours_slept": 5.5, "stress_level": 4, "caffeine_drinks": 3},
    )
    result = world.read(me)
    latest = result.latest_play
    assert latest.context == ("short_sleep", "high_stress", "high_caffeine")
    assert latest.score.counts.n_lure == 14 and latest.valid
    body = result.to_json()
    assert body["latest_play"]["per_bin"] == [
        {"bin": 4, "answered": 8, "lookalike": 4, "rate": 0.5},
        {"bin": 5, "answered": 6, "lookalike": 6, "rate": 1.0},
    ]
    assert [h["play_id"] for h in body["history"]] == [p.play_id for p in result.history]
    assert body["history"][0]["memory_age"] == pytest.approx(40, abs=0.5)
    assert "detail_score" in body["history"][0] and "d" not in body["history"][0]
    assert set(body) == {
        "status",
        "game_id",
        "real_age",
        "memory_age",
        "gap",
        "gap_band",
        "current",
        "latest_play",
        "change",
        "trend",
        "history",
        "check_in_effects",
        "norm",
        "note",
    }


def test_check_in_effects_from_the_norm(world):
    for i in range(30):
        age = 22 + 2 * i
        pid = world.player(age)
        short = i % 3 == 0
        world.play(
            pid, age, logit=line(age) - (0.3 if short else 0), check_in={"hours_slept": 5 if short else 7.5}
        )
    me = world.player(40)
    effects = {(e.factor, e.bucket): e for e in world.read(me).check_in_effects}
    assert set(effects) == {("sleep", "under_6h"), ("sleep", "6_to_8h")}
    assert effects[("sleep", "under_6h")].players == 10
    assert effects[("sleep", "under_6h")].mean_residual < effects[("sleep", "6_to_8h")].mean_residual


def test_norm_leaves_the_requester_out(world):
    world.norm(players=25)
    me = world.player(40)
    for days in (3, 2, 1):
        world.play(me, 40, days_ago=days)
    assert world.read(me).norm.players == 25
    other = world.players.list_all()[0].player_id
    assert world.read(other).norm.players == 25  # 24 others + me


def test_norm_cache_lasts_60_seconds_and_never_holds_the_requester(world):
    world.norm(players=25)
    me = world.player(40)
    world.play(me, 40)
    assert world.read(me).norm.players == 25
    newcomer = world.player(30)
    world.play(newcomer, 30)
    world.now = 30.0
    assert world.read(me).norm.players == 25  # cached
    world.now = 61.0
    assert world.read(me).norm.players == 26  # expired
    assert world.read(newcomer).norm.players == 26  # rebuilt without the newcomer, with me


def test_cell_difficulties_keep_harder_cells_from_lowering_the_ability(world):
    for i in range(30):
        age = 22 + 2 * i
        pid = world.player(age)
        world.play(
            pid,
            age,
            cells={(5, "2-5"): (LURES, k_for(line(age))), (1, "11-18"): (LURES, k_for(line(age) - 2))},
        )
    easy_only, hard_only = world.player(40), world.player(40)
    world.play(easy_only, 40, cells={(5, "2-5"): (LURES, k_for(line(40)))})
    world.play(hard_only, 40, cells={(1, "11-18"): (LURES, k_for(line(40) - 2))})
    easy, hard = world.read(easy_only), world.read(hard_only)
    assert easy.norm.cells == 2
    # The hard cell's answers are 2 logits lower; its difficulty takes almost all of that out.
    # (Not all: difficulties come from proportions pooled over ages, which isn't logit-linear.)
    assert abs(easy.current.ability - hard.current.ability) < 0.1


def test_practice_slope_is_removed_when_clear(world):
    for i in range(30):
        age = 22 + 2 * i
        pid = world.player(age)
        for n in (1, 2, 3):
            world.play(pid, age, logit=line(age) + 0.3 * (n - 1), days_ago=10 * (4 - n))
    me = world.player(40)
    result = world.read(me)
    assert result.norm.practice_slope > 0.05  # the score rose with ln(play number)
    assert result.norm.ability_per_decade == pytest.approx(-0.2, abs=0.01)
    assert result.norm.detail_per_decade < 0  # the practice rise is removed, the age slope stays


def norm_internals(world, requester):
    world.read(requester)
    return world.handler._norm_cache[GAME][1]


def test_tau_is_day_to_day_variance_beyond_sampling_noise(world):
    for i in range(30):  # two plays each, 0.5 apart in logit
        age = 22 + 2 * i
        pid = world.player(age)
        world.play(pid, age, logit=line(age) + 0.25, days_ago=20)
        world.play(pid, age, logit=line(age) - 0.25, days_ago=10)
    me = world.player(40)
    world.play(me, 40)
    result = world.read(me)

    # Recompute tau_s^2 from the same building blocks: difficulty from the pooled counts, then
    # each play's detail score (no practice slope: scores fall from play 1 to play 2).
    pooled_n, pooled_k = 60 * LURES, 0
    plays = []
    for i in range(30):
        age = 22 + 2 * i
        ks = (k_for(line(age) + 0.25), k_for(line(age) - 0.25))
        pooled_k += sum(ks)
        plays.append(ks)
    difficulty = _Difficulties({CELL: [pooled_n, pooled_k]})
    within, sampling = 0.0, []
    for ks in plays:
        scores = [detail(k, difficulty) for k in ks]
        mean = sum(s for s, _ in scores) / 2
        within += sum((s - mean) ** 2 for s, _ in scores)
        sampling += [se**2 for _, se in scores]
    tau2 = within / 30 - sum(sampling) / len(sampling)
    assert result.norm.practice_slope == 0 and tau2 > 0
    assert result.norm.tau == pytest.approx(math.sqrt(tau2), abs=1e-9)
    s_me, my_se = detail(k_for(line(40)), difficulty)
    assert result.current.detail_score == pytest.approx(s_me, abs=1e-9)
    assert result.current.se == pytest.approx(math.sqrt(my_se**2 + tau2), abs=1e-9)
    assert result.to_json()["norm"]["tau"] == round(math.sqrt(tau2), 4)


def test_tau_is_zero_without_day_to_day_variation_and_defaults_until_10_df(world):
    for i in range(30):
        age = 22 + 2 * i
        pid = world.player(age)
        world.play(pid, age, days_ago=20)
        world.play(pid, age, days_ago=10)
    me = world.player(40)
    world.play(me, 40)
    result = world.read(me)
    difficulty = norm_internals(world, me).difficulty
    _, my_se = detail(k_for(line(40)), difficulty)
    assert result.norm.tau == 0 and result.current.se == pytest.approx(my_se, abs=1e-12)

    fresh = World().norm(players=30, plays=1)  # no player has two plays: tau_s^2 = 0.0025
    me = fresh.player(40)
    fresh.play(me, 40)
    result = fresh.read(me)
    _, my_se = detail(k_for(line(40)), norm_internals(fresh, me).difficulty)
    assert result.norm.tau == pytest.approx(0.05)  # tau_s^2 = 0.0025
    assert result.current.se == pytest.approx(math.sqrt(my_se**2 + 0.0025), abs=1e-12)


def test_ldi_per_decade_is_raw_ldi_against_age(world):
    for i in range(30):  # lookalike rate falls 0.01 per year of age: LDI -0.1 per decade
        age = 22 + 2 * i
        pid = world.player(age)
        world.play(pid, age, cells={CELL: (100, 90 - (age - 22))})
    me = world.player(40)
    assert world.read(me).norm.ldi_per_decade == pytest.approx(-0.1, abs=1e-9)


def test_unknown_player_or_game(world):
    world.norm(players=3)
    with pytest.raises(NotFoundError):
        world.read(999)
    me = world.player(30)
    with pytest.raises(NotFoundError):
        world.handler.memory_age(me, MemoryAgeQuery(1))


# ---- recognition --------------------------------------------------------------------


def test_recognition_of_a_play(world):
    play = world.plays.create(1, GAME)
    world.store.add_play(play.play_id, 1, 1, GAME, NOW, 30, finished=False)
    world.store.add_level(play.play_id, 11, trials(level_rows()), level_id=501, level_number=1, lag_min=2)
    world.store.add_level(play.play_id, 12, trials(level_rows()), level_id=502, level_number=2, lag_min=2)
    result = world.handler.recognition(play.play_id)
    assert [lvl.attempt_id for lvl in result.levels] == [11, 12]
    assert result.score.counts.n_new == 6 and result.score.counts.n_new_eligible == 2
    assert result.score.rec == pytest.approx(1.0) and result.score.ldi == pytest.approx(1.0)
    body = result.to_json()
    assert body["levels"][0]["level_number"] == 1 and body["levels"][0]["lag_min"] == 2
    assert body["per_lag_band"] == [{"band": "2-5", "answered": 2, "lookalike": 2, "rate": 1.0}]


def test_recognition_without_trials_and_unknown_play(world):
    play = world.plays.create(1, GAME)
    body = world.handler.recognition(play.play_id).to_json()
    assert body["rec"] is None and body["counts"]["n_new"] == 0 and body["levels"] == []
    with pytest.raises(NotFoundError):
        world.handler.recognition(999)


def test_scoring_vectors_through_the_handler(world):
    for name, lag_min, rows, expected in load_scoring_vectors():
        play = world.plays.create(1, GAME)
        world.store.add_play(play.play_id, 1, 1, GAME, NOW, 30, finished=False)
        world.store.add_level(play.play_id, play.play_id, trials(rows), lag_min=lag_min)
        result = world.handler.recognition(play.play_id)
        assert_rates(result.score, expected, name)
        assert_rates(result.levels[0].score, expected, name)
        assert Recognition.from_counts(RecognitionCounts.from_trials(trials(rows), lag_min)) == result.score
