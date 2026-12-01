from internal.data.game_store import GameStore
from internal.data.repository import Repository
from internal.handlers.catalog_handler import CatalogHandler


def test_list_and_get_include_domain_name(db):
    store = GameStore(db)
    games = store.list_all()
    assert games and [g.name for g in games] == sorted(g.name for g in games)
    game = store.get_by_id(games[0].game_id)
    assert game == games[0] and game.domain_name
    assert store.get_by_id(0) is None


def test_quick_match_catalog_has_ten_progressively_faster_levels(db):
    game = next(game for game in GameStore(db).list_all() if game.name == "Quick Match")
    detail = CatalogHandler(Repository.from_database(db)).get_game(game.game_id)
    assert game.domain_name == "processing_speed"
    assert [level.level_number for level in detail.levels] == list(range(1, 11))
    assert [int(level.settings["time_limit"]) for level in detail.levels] == [
        2000,
        1200,
        1100,
        1000,
        900,
        800,
        700,
        600,
        500,
        400,
    ]
    assert [int(level.settings["max_errors"]) for level in detail.levels] == [2] + [1] * 9
    assert all(level.settings["trial_count"] == 12 for level in detail.levels)


# Lookalikes level table: trial_count, repeat_count, lure_count, lag_min, lag_max,
# lure_bin_min, lure_bin_max, close_lure_count, family_count, time_limit, max_errors.
LOOKALIKES_LEVELS = [
    (20, 4, 4, 2, 5, 5, 5, 4, 6, 4000, 2),
    (20, 4, 4, 2, 6, 4, 5, 2, 6, 4000, 2),
    (22, 4, 5, 3, 8, 4, 4, 5, 5, 3500, 2),
    (22, 4, 5, 3, 9, 3, 4, 3, 5, 3500, 2),
    (24, 5, 5, 4, 10, 3, 3, 5, 4, 3500, 2),
    (24, 5, 5, 4, 12, 2, 3, 3, 4, 3500, 2),
    (26, 5, 6, 5, 13, 2, 2, 6, 3, 3500, 2),
    (26, 5, 6, 6, 15, 1, 2, 3, 3, 3500, 2),
    (28, 6, 6, 6, 16, 1, 2, 4, 2, 3500, 2),
    (28, 6, 6, 7, 18, 1, 1, 6, 2, 3500, 2),
]
LOOKALIKES_SETTINGS = (
    "trial_count",
    "repeat_count",
    "lure_count",
    "lag_min",
    "lag_max",
    "lure_bin_min",
    "lure_bin_max",
    "close_lure_count",
    "family_count",
    "time_limit",
    "max_errors",
)


def test_lookalikes_catalog_has_ten_levels_with_the_designed_settings(db):
    game = next(game for game in GameStore(db).list_all() if game.name == "Lookalikes")
    detail = CatalogHandler(Repository.from_database(db)).get_game(game.game_id)
    assert game.domain_name == "memory"
    assert "Lookalike" in game.instructions
    assert [level.level_number for level in detail.levels] == list(range(1, 11))
    for level, expected in zip(detail.levels, LOOKALIKES_LEVELS):
        assert set(level.settings) == set(LOOKALIKES_SETTINGS)
        row = tuple(int(level.settings[name]) for name in LOOKALIKES_SETTINGS)
        assert row == expected, f"level {level.level_number}"
        trials, repeats, lures = row[0], row[1], row[2]
        assert trials - 2 * (repeats + lures) == 4, "every level has 4 foils"
        assert row[3] <= row[4] and row[5] <= row[6] and row[7] <= lures
