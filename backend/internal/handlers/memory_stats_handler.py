"""Lookalikes memory stats: a play's recognition scores, and a player's memory age.

The memory age reads a player's detail score against a norm fitted, on each request, to
other players' plays of the same game. Standard library only (math, statistics). Takes and
returns models. (Spec section 9, memory-age method v3: norm on the detail-score scale.)

Per play (counts from SQL), each answered lure is y = 1 if answered lookalike, else 0, in a
cell c = (similarity bin, lag band); timeouts are skipped.
  Cell difficulties come from the norm's pooled counts: r_c = (k_c + 0.5)/(n_c + 1),
  b_c = -logit(r_c). A cell without norm data takes the n-weighted mean b of its bin, else
  the overall n-weighted mean (0 when the norm has no data at all).
  Ability theta = MAP of sum_c [k_c log p_c + (n_c - k_c) log(1 - p_c)] - theta^2/(2*2.25)
  with p_c = sigmoid(theta - b_c), by Newton's method from 0;
  SE_theta = 1/sqrt(sum_c n_c p_c (1 - p_c) + 1/2.25).
  Detail score s = sigmoid(theta - b_ref), the chance of catching a medium lookalike (the
  bin 3, lag 6-10 cell); SE_s = s(1 - s) SE_theta; s_adj = s - g ln(play_number).
The norm is a quadratic in (x - 50), x = max(age, 22), through each other player's mean
s_adj (a line when the quadratic doesn't fall at both ends). A player's plays are pooled
with equal weights; the memory age solves fit(m) = mean s_adj by bisection. REC, LDI and
bias are reported as before (MST definitions).
A play is left out of the reading (but still listed) when it has a validity flag.
"""

import math
import statistics
import time
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Optional

from internal.errors import NotFoundError
from internal.models.memory_stats import (
    CONTEXT_FLAGS,
    DEFAULT_TAU,
    FACTOR_ORDER,
    PEAK_AGE,
    AgeReading,
    ChangeReading,
    CheckInEffect,
    CurrentReading,
    HistoryEntry,
    MemoryAge,
    NormSummary,
    PlayRecognition,
    PlaySummary,
    Recognition,
    RecognitionCounts,
    TrendReading,
)

Z80 = 1.2816  # two-sided 80% normal quantile
AGE_FLOOR = 18  # the lowest age a range reaches
PRIOR_VARIANCE = 1.5**2  # theta ~ N(0, 1.5^2)
NEWTON_TOLERANCE, NEWTON_MAX_STEPS = 1e-6, 50
REFERENCE_CELL = (3, "6-10")  # the detail score is the chance of catching this cell's lookalikes
CENTRE_AGE = 50  # the norm curve is a polynomial in (x - 50)
NORM_MIN_PLAYERS = 20
NORM_PLAYS_PER_PLAYER = 3  # each other player's first valid plays
NORM_CACHE_SECONDS = 60
DEFAULT_DAY_VARIANCE = DEFAULT_TAU**2  # tau_s^2 until the norm has 10 within-player degrees of freedom
MIN_WITHIN_DF = 10
READING_DAYS = 180
READING_MAX_PLAYS = 5
BASELINE_PLAYS, RECENT_PLAYS, CHANGE_MIN_PLAYS = 3, 2, 5
TREND_MIN_PLAYS = 4
# Validity: a play is left out of the reading when any of these hold.
MIN_REC, MAX_BIAS, MAX_NEW_LOOKALIKE = 0.40, 0.30, 0.25
MAX_TIMEOUT_SHARE, MIN_LURE_ANSWERS = 0.15, 10
CONTEXT_ORDER = ("short_sleep", "high_stress", "high_caffeine")


class MemoryStatsHandler:
    def __init__(self, repo, clock=datetime.now, timer=time.monotonic):
        """`clock` gives "now" (for real age and the 180-day window); `timer` ages the norm cache."""
        self._players = repo.player_store
        self._games = repo.game_store
        self._plays = repo.game_play_store
        self._stats = repo.memory_stats_store
        self._clock, self._timer = clock, timer
        self._norm_cache = {}  # game_id -> (built_at, _Norm)

    def recognition(self, play_id):
        if self._plays.get_by_id(play_id) is None:
            raise NotFoundError(f"Game play {play_id} not found")
        score = self._stats.recognition_play(play_id) or Recognition.from_counts(RecognitionCounts())
        return PlayRecognition(
            play_id, score, self._stats.recognition_levels(play_id), self._stats.recognition_cells(play_id)
        )

    def memory_age(self, player_id, query):
        player = self._players.get_by_id(player_id)
        if player is None:
            raise NotFoundError(f"Player {player_id} not found")
        game_id = query.game_id
        if self._games.get_by_id(game_id) is None:
            raise NotFoundError(f"Game {game_id} not found")

        now = self._clock()
        real_age = _age_on(player.birthday, now.date())
        rows = self._stats.norm_plays(game_id)
        mine_rows = sorted(
            (r for r in rows if r.player_id == player_id), key=lambda r: (r.started_at, r.play_id)
        )
        cells, buckets = self._stats.play_cells(game_id), self._stats.check_ins(game_id)

        norm = self._cached_norm(game_id, player_id)
        if norm is None:
            others = [r for r in rows if r.player_id != player_id]
            norm = _build_norm(others, _group_cells(cells), _group_buckets(buckets))
            self._norm_cache[game_id] = (self._timer(), norm)

        mine_ids = {r.play_id for r in mine_rows}
        my_cells = _group_cells(c for c in cells if c.play_id in mine_ids)
        my_buckets = _group_buckets(buckets)
        mine = [_prepare(r, my_cells, my_buckets) for r in mine_rows]
        for p in mine:
            _score(p, norm)
        return _memory_age(game_id, real_age, now, mine, norm)

    def _cached_norm(self, game_id, player_id):
        """A norm built within NORM_CACHE_SECONDS that already leaves this player out."""
        cached = self._norm_cache.get(game_id)
        if cached is None:
            return None
        built_at, norm = cached
        if self._timer() - built_at > NORM_CACHE_SECONDS or player_id in norm.player_ids:
            return None
        return norm


# ---- one play -------------------------------------------------------------------


@dataclass
class _Play:
    row: object  # MemoryPlay
    cells: list  # LureCells (for per_bin)
    answers: list  # [((bin, band), n_c, k_c)]: answered lures and lookalike answers, n_c >= 1
    flags: tuple
    context: tuple
    buckets: list  # CheckInBuckets of the play's session
    theta: Optional[float] = None
    s: Optional[float] = None  # detail score
    se: Optional[float] = None  # SE_s
    s_adj: Optional[float] = None

    @property
    def valid(self):
        return not self.flags and self.s is not None


def _prepare(row, cells_by_play, buckets_by_session):
    counts, score = row.score.counts, row.score
    new_lookalike = counts.new_eligible_lookalike / counts.n_new_eligible if counts.n_new_eligible else None
    flags = []
    if score.rec is None or score.rec < MIN_REC:
        flags.append("low_rec")
    if (score.bias is not None and score.bias > MAX_BIAS) or (
        new_lookalike is not None and new_lookalike > MAX_NEW_LOOKALIKE
    ):
        flags.append("bias")
    if counts.timeouts > MAX_TIMEOUT_SHARE * counts.trials:
        flags.append("timeouts")
    if counts.n_lure < MIN_LURE_ANSWERS:
        flags.append("few_lures")

    buckets = buckets_by_session.get(row.session_id, [])
    present = {CONTEXT_FLAGS.get((b.factor, b.bucket)) for b in buckets}
    context = tuple(flag for flag in CONTEXT_ORDER if flag in present)

    cells = cells_by_play.get(row.play_id, [])
    answers = [((c.bin, c.lag_band), c.answered, c.lookalike) for c in cells if c.answered >= 1]
    return _Play(row, cells, answers, tuple(flags), context, buckets)


def _sigmoid(x):
    if x >= 0:
        return 1 / (1 + math.exp(-x))
    z = math.exp(x)
    return z / (1 + z)


class _Difficulties:
    """Cell difficulties b_c = -logit((k + 0.5)/(n + 1)) from pooled norm counts {cell: [n, k]}.
    An unknown cell takes the n-weighted mean b of its bin, else the overall n-weighted mean."""

    def __init__(self, pooled):
        self.known = {}
        by_bin, overall = defaultdict(lambda: [0.0, 0]), [0.0, 0]
        for (b, band), (n, k) in pooled.items():
            r = (k + 0.5) / (n + 1)
            difficulty = -math.log(r / (1 - r))
            self.known[(b, band)] = difficulty
            for total in (by_bin[b], overall):
                total[0] += n * difficulty
                total[1] += n
        self.by_bin = {b: s / n for b, (s, n) in by_bin.items()}
        self.overall = overall[0] / overall[1] if overall[1] else 0.0

    def __call__(self, key):
        if key in self.known:
            return self.known[key]
        return self.by_bin.get(key[0], self.overall)


def _ability(answers, difficulty):
    """MAP ability and its SE for [(cell, n, k)], or (None, None) without answered lures."""
    if not answers:
        return None, None
    cells = [(difficulty(key), n, k) for key, n, k in answers]

    def score_and_information(theta):
        score, information = -theta / PRIOR_VARIANCE, 1 / PRIOR_VARIANCE
        for b, n, k in cells:
            p = _sigmoid(theta - b)
            score += k - n * p
            information += n * p * (1 - p)
        return score, information

    theta = 0.0
    for _ in range(NEWTON_MAX_STEPS):
        score, information = score_and_information(theta)
        step = score / information
        theta += step
        if abs(step) < NEWTON_TOLERANCE:
            break
    return theta, 1 / math.sqrt(score_and_information(theta)[1])


def _detail_score(theta, se_theta, b_ref):
    """(s, SE_s): s = sigmoid(theta - b_ref), SE_s = s(1 - s) SE_theta."""
    s = _sigmoid(theta - b_ref)
    return s, s * (1 - s) * se_theta


def _score(play, norm):
    play.theta, se_theta = _ability(play.answers, norm.difficulty)
    if play.theta is not None:
        play.s, play.se = _detail_score(play.theta, se_theta, norm.difficulty(REFERENCE_CELL))
        play.s_adj = play.s - norm.practice_slope * math.log(play.row.play_number)


# ---- the norm ---------------------------------------------------------------------


@dataclass(frozen=True)
class _Fit:
    """OLS y = sum_j coef[j] * (x - 50)^j (a line or a quadratic), with Sigma = s_e^2 (X'X)^-1."""

    coef: tuple
    cov: tuple  # rows of Sigma
    s_e2: float  # residual variance
    n: int

    def basis(self, x):
        t = x - CENTRE_AGE
        return (1.0, t, t * t)[: len(self.coef)]

    def at(self, x):
        return sum(c * v for c, v in zip(self.coef, self.basis(x)))

    def slope(self, x):
        return self.coef[1] + 2 * self.b2 * (x - CENTRE_AGE)

    def variance_at(self, x):
        """gvec(x)' Sigma gvec(x): the variance of the fitted curve at x."""
        g = self.basis(x)
        return sum(g[i] * self.cov[i][j] * g[j] for i in range(len(g)) for j in range(len(g)))

    @property
    def b1(self):
        return self.coef[1]

    @property
    def b2(self):
        return self.coef[2] if len(self.coef) == 3 else 0.0

    @property
    def se_b1(self):
        return math.sqrt(self.cov[1][1])


def _inverse(matrix):
    """Inverse of a small square matrix by Gauss-Jordan elimination, or None if singular."""
    size = len(matrix)
    rows = [list(row) + [float(i == j) for j in range(size)] for i, row in enumerate(matrix)]
    for col in range(size):
        pivot = max(range(col, size), key=lambda r: abs(rows[r][col]))
        if abs(rows[pivot][col]) < 1e-12:
            return None
        rows[col], rows[pivot] = rows[pivot], rows[col]
        lead = rows[col][col]
        rows[col] = [v / lead for v in rows[col]]
        for r in range(size):
            if r != col and rows[r][col]:
                factor = rows[r][col]
                rows[r] = [a - factor * b for a, b in zip(rows[r], rows[col])]
    return [row[size:] for row in rows]


def _polyfit(xs, ys, terms):
    """OLS of ys on (1, x - 50[, (x - 50)^2]), terms = 2 or 3; None if it can't be fitted."""
    n = len(xs)
    if n <= terms:
        return None
    basis = [(1.0, x - CENTRE_AGE, (x - CENTRE_AGE) ** 2)[:terms] for x in xs]
    xtx = [[sum(b[i] * b[j] for b in basis) for j in range(terms)] for i in range(terms)]
    inverse = _inverse(xtx)
    if inverse is None:
        return None
    xty = [sum(b[i] * y for b, y in zip(basis, ys)) for i in range(terms)]
    coef = tuple(sum(inverse[i][j] * xty[j] for j in range(terms)) for i in range(terms))
    residuals = (y - sum(c * v for c, v in zip(coef, b)) for b, y in zip(basis, ys))
    s_e2 = sum(r * r for r in residuals) / (n - terms)
    return _Fit(coef, tuple(tuple(s_e2 * v for v in row) for row in inverse), s_e2, n)


def _norm_curve(xs, ys, age_max):
    """The quadratic, or the line when the quadratic's slope isn't negative at 22 and age_max."""
    fit = _polyfit(xs, ys, 3)
    if fit is None or not (fit.slope(PEAK_AGE) < 0 and fit.slope(age_max) < 0):
        fit = _polyfit(xs, ys, 2)
    return fit


def _per_decade(xs, ys):
    fit = _polyfit(xs, ys, 2)
    return fit.b1 * 10 if fit else None


@dataclass
class _Norm:
    player_ids: frozenset  # every other player considered (the requester is never one)
    difficulty: _Difficulties = field(default_factory=lambda: _Difficulties({}))
    practice_slope: float = 0.0
    day_var: float = DEFAULT_DAY_VARIANCE  # tau_s^2
    fit: Optional[_Fit] = None
    ready: bool = False
    summary: NormSummary = field(default_factory=NormSummary)
    check_in_effects: list = field(default_factory=list)


def _practice_slope(groups):
    """Pooled within-player OLS slope of s on ln(play_number), and its SE (None if unknown)."""
    sxx = sxy = 0.0
    obs = players = 0
    centred = []
    for plays in groups:
        if len(plays) < 2:
            continue
        xs = [math.log(p.row.play_number) for p in plays]
        ys = [p.s for p in plays]
        x_mean, y_mean = statistics.fmean(xs), statistics.fmean(ys)
        pairs = [(x - x_mean, y - y_mean) for x, y in zip(xs, ys)]
        sxx += sum(x * x for x, _ in pairs)
        sxy += sum(x * y for x, y in pairs)
        centred.extend(pairs)
        obs, players = obs + len(plays), players + 1
    if sxx == 0:
        return 0.0, None
    slope = sxy / sxx
    df = obs - players - 1
    if df <= 0:
        return slope, None
    residual = sum((y - slope * x) ** 2 for x, y in centred) / df
    return slope, math.sqrt(residual / sxx)


def _build_norm(rows, cells_by_play, buckets_by_session):
    """The norm from other players' rows (MemoryPlays): each player's first <= 3 valid plays."""
    norm = _Norm(frozenset(r.player_id for r in rows))
    by_player = defaultdict(list)
    for row in sorted(rows, key=lambda r: (r.player_id, r.play_number)):
        if len(by_player[row.player_id]) < NORM_PLAYS_PER_PLAYER:
            play = _prepare(row, cells_by_play, buckets_by_session)
            if not play.flags and play.answers:
                by_player[row.player_id].append(play)
    groups = [plays for plays in by_player.values() if plays]
    plays = [p for group in groups for p in group]
    if not plays:
        return norm

    # Cell difficulties from the pooled counts, then every norm play's ability and score.
    pooled = defaultdict(lambda: [0, 0])
    for p in plays:
        for key, n, k in p.answers:
            pooled[key][0] += n
            pooled[key][1] += k
    norm.difficulty = _Difficulties(pooled)
    b_ref = norm.difficulty(REFERENCE_CELL)
    for p in plays:
        p.theta, se_theta = _ability(p.answers, norm.difficulty)
        p.s, p.se = _detail_score(p.theta, se_theta, b_ref)

    # Practice: g only when clearly positive (g - 2 SE > 0).
    slope, slope_se = _practice_slope(groups)
    norm.practice_slope = slope if slope_se is not None and slope - 2 * slope_se > 0 else 0.0
    for p in plays:
        p.s_adj = p.s - norm.practice_slope * math.log(p.row.play_number)

    # Day-to-day variance tau_s^2: the within-player variance of s_adj (pooled over players
    # with >= 2 valid plays) minus the mean SE_s^2 of those same plays.
    within, df, sampling = 0.0, 0, []
    for group in groups:
        if len(group) >= 2:
            mean = statistics.fmean(p.s_adj for p in group)
            within += sum((p.s_adj - mean) ** 2 for p in group)
            df += len(group) - 1
            sampling.extend(p.se**2 for p in group)
    if df >= MIN_WITHIN_DF:
        norm.day_var = max(within / df - statistics.fmean(sampling), 0.0)

    # One point per player: x = max(mean age, 22), y = mean s_adj.
    ages = [statistics.fmean(p.row.age for p in group) for group in groups]
    xs = [max(age, PEAK_AGE) for age in ages]
    ys = [statistics.fmean(p.s_adj for p in group) for group in groups]
    recs = [statistics.fmean(p.row.score.rec for p in group) for group in groups]
    abilities = [statistics.fmean(p.theta for p in group) for group in groups]
    ldis = [
        (x, statistics.fmean(p.row.score.ldi for p in group))
        for x, group in zip(xs, groups)
        if all(p.row.score.ldi is not None for p in group)
    ]
    norm.fit = fit = _norm_curve(xs, ys, max(ages))
    norm.ready = bool(fit and len(groups) >= NORM_MIN_PLAYERS and fit.b1 + 2 * fit.se_b1 < 0)
    norm.summary = NormSummary(
        ready=norm.ready,
        players=len(groups),
        age_min=min(ages),
        age_max=max(ages),
        detail_per_decade=fit.b1 * 10 if fit else None,
        curvature=fit.b2 if fit else None,
        ability_per_decade=_per_decade(xs, abilities),
        ldi_per_decade=_per_decade([x for x, _ in ldis], [y for _, y in ldis]),
        rec_mean=statistics.fmean(recs),
        rec_per_decade=_per_decade(xs, recs),
        practice_slope=norm.practice_slope,
        tau=math.sqrt(norm.day_var),
        cells=len(norm.difficulty.known),
    )
    if norm.ready:
        norm.check_in_effects = _check_in_effects(plays, fit)
    return norm


def _check_in_effects(plays, fit):
    """Mean residual from the norm curve per check-in bucket, over the norm's plays."""
    groups = defaultdict(list)
    for p in plays:
        residual = p.s_adj - fit.at(max(p.row.age, PEAK_AGE))
        for b in p.buckets:
            groups[(FACTOR_ORDER.index(b.factor), b.bucket_order, b.factor, b.bucket)].append((p, residual))
    return [
        CheckInEffect(
            factor, bucket, len({p.row.player_id for p, _ in items}), statistics.fmean(r for _, r in items)
        )
        for (_, _, factor, bucket), items in sorted(groups.items())
    ]


# ---- the reading ------------------------------------------------------------------


def _solve_age(fit, xbar, age_max):
    """(m, at_peak, below_range): fit(m) = xbar on [22, age_max] by bisection. The curve falls
    over that range (the quadratic is kept only if it falls at both ends; a ready line falls)."""
    if xbar >= fit.at(PEAK_AGE):
        return float(PEAK_AGE), True, False
    if xbar <= fit.at(age_max):
        return float(age_max), False, True
    lo, hi = float(PEAK_AGE), float(age_max)
    while hi - lo > 1e-9:
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if fit.at(mid) > xbar else (lo, mid)
    return (lo + hi) / 2, False, False


def _reading(norm, xbar, se_x2):
    """Memory age for a mean s_adj with variance se_x2, by inverting the norm curve."""
    fit, age_max = norm.fit, norm.summary.age_max
    m, at_peak, below_range = _solve_age(fit, xbar, age_max)
    se_m = math.sqrt(se_x2 + fit.variance_at(m)) / abs(fit.slope(m))
    low, high = max(m - Z80 * se_m, AGE_FLOOR), m + Z80 * se_m
    clamped = below_range or high > age_max
    high = min(high, age_max)
    return AgeReading(m, min(low, high), high, at_peak, clamped)


def _pooled(plays, day_var):
    """Equal-weight mean of s_adj, and its SE sqrt(sum SE_s^2 + k tau_s^2)/k."""
    k = len(plays)
    mean = statistics.fmean(p.s_adj for p in plays)
    return mean, math.sqrt(sum(p.se**2 for p in plays) + k * day_var) / k


def _phi(z):
    return 0.5 * (1 + math.erf(z / math.sqrt(2)))


def _change(valid, day_var):
    if len(valid) < CHANGE_MIN_PLAYS:
        return ChangeReading()
    baseline = [p for p in valid if not p.context][:BASELINE_PLAYS]
    recent = valid[-RECENT_PLAYS:]
    if not baseline or {p.row.play_id for p in recent} & {p.row.play_id for p in baseline}:
        return ChangeReading()
    base_mean, base_se = _pooled(baseline, day_var)
    recent_mean, recent_se = _pooled(recent, day_var)
    delta = recent_mean - base_mean
    threshold = 1.96 * math.sqrt(recent_se**2 + base_se**2)
    same_side = all(p.s_adj > base_mean for p in recent) or all(p.s_adj < base_mean for p in recent)
    meaningful = abs(delta) > threshold and same_side
    direction = ("higher" if delta > 0 else "lower") if meaningful else None
    return ChangeReading(True, meaningful, direction, delta, threshold)


def _trend(valid):
    if len(valid) < TREND_MIN_PLAYS:
        return TrendReading()
    fit = _polyfit(list(range(1, len(valid) + 1)), [p.s_adj for p in valid], 2)
    slope, se = fit.b1, fit.se_b1
    direction = "steady" if abs(slope) <= 2 * se else "rising" if slope > 0 else "falling"
    return TrendReading(direction, slope, se)


def _memory_age(game_id, real_age, now, mine, norm):
    valid = [p for p in mine if p.valid]
    since = now - timedelta(days=READING_DAYS)
    used = [p for p in valid if p.row.started_at >= since][-READING_MAX_PLAYS:]

    if not mine:
        status = "no_plays"
    elif not used:
        status = "insufficient_data"
    elif not norm.ready:
        status = "norms_not_ready"
    else:
        status = "provisional" if len(used) < BASELINE_PLAYS else "ok"

    reading = current = gap = gap_band = None
    if used:
        xbar, se_x = _pooled(used, norm.day_var)
        total = sum((p.row.score.counts for p in used), RecognitionCounts())
        peer = None
        if norm.ready:
            reading = _reading(norm, xbar, se_x**2)
            gap = reading.estimate - real_age
            gap_band = (
                "younger" if reading.high < real_age else "older" if reading.low > real_age else "typical"
            )
            spread = math.sqrt(norm.fit.s_e2 + se_x**2)
            peer = _phi((xbar - norm.fit.at(max(real_age, PEAK_AGE))) / spread)
        ability = statistics.fmean(p.theta for p in used)
        current = CurrentReading(len(used), ability, xbar, se_x, Recognition.from_counts(total), peer)

    latest = mine[-1] if mine else None
    latest_play = (
        PlaySummary(
            latest.row.play_id, latest.valid, latest.flags, latest.context, latest.row.score, latest.cells
        )
        if latest
        else None
    )
    history = [
        HistoryEntry(
            p.row.play_id,
            p.row.started_at,
            p.valid,
            p.flags,
            p.context,
            p.theta,
            p.s_adj,
            _reading(norm, p.s_adj, p.se**2 + norm.day_var) if norm.ready and p.s_adj is not None else None,
        )
        for p in mine
    ]
    return MemoryAge(
        status=status,
        game_id=game_id,
        real_age=real_age,
        reading=reading,
        gap=gap,
        gap_band=gap_band,
        current=current,
        latest_play=latest_play,
        change=_change(valid, norm.day_var),
        trend=_trend(valid),
        history=history,
        check_in_effects=norm.check_in_effects,
        norm=norm.summary,
    )


# ---- helpers ----------------------------------------------------------------------


def _group_cells(cells):
    grouped = defaultdict(list)
    for cell in cells:
        grouped[cell.play_id].append(cell)
    return grouped


def _group_buckets(buckets):
    grouped = defaultdict(list)
    for b in buckets:
        grouped[b.session_id].append(b)
    return grouped


def _age_on(birthday, day):
    return day.year - birthday.year - ((day.month, day.day) < (birthday.month, birthday.day))
