# Brain Arcade

MySQL + Flask (Python) + React (Vite). Database design: [SCHEMA.md](SCHEMA.md).

```
scripts/       db_rebuild.sh, db_backup.sh
backend/database/  schema.sql, seed.sql, demo_queries.sql (analysis queries), backups/ (mysqldump output),
                   quick_match_catalog.sql and missing_piece_catalog.sql (catalog updates for existing databases)
backend/internal/
  server.py        app factory: wires Database -> Repository -> handlers -> routes
  models/          dataclasses that cross the API boundary (request parsing/validation, response JSON)
  routes/          HTTP only: JSON -> request model, call handler, model -> JSON
  handlers/        business rules (existence, uniqueness); receives the Repository in its constructor
  data/            SQL only; one <table>_store/ directory per table (store, fake, test, sql/*.sql queries),
                   stats_store/ for cross-table reporting queries,
                   + shared database.py, sql_loader.py, and repository.py (one field per store)
  conftest.py      shared test fixtures (fake_repo); data/conftest.py has DB test fixtures
  **/*_test.py     tests live next to the file they test
frontend/src/
  main.jsx         page routes
  api/             backend calls (client.js fetch wrapper + one file per resource)
  components/      one component per file
  pages/           compose components into pages
  games/drift/     Drift's game logic, tutorial and tests
  games/quick-match/    Quick Match's game logic and tests
  games/missing-piece/  Missing Piece's puzzle engine, game state, UI and tests
```

## Setup

1. **Credentials:** `cp backend/.env.example backend/.env` and set `DB_PASSWORD` (and `DB_USER` if not root).
2. **Database:** `./scripts/db_rebuild.sh` drops and recreates `brain_arcade` from `schema.sql` + `seed.sql`.
   - Back up: `./scripts/db_backup.sh` writes `backend/database/backups/brain_arcade_<timestamp>.sql`
   - Restore a backup: `./scripts/db_rebuild.sh backend/database/backups/<file>.sql`
3. **Backend** (port 5001):
   ```
   cd backend
   python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
   .venv/bin/python -m internal.server
   .venv/bin/python -m pytest      # uses FakePlayerStore, no DB needed
   RUN_DB_TESTS=1 .venv/bin/python -m pytest   # also runs player_store_test.py against MySQL
   ```
4. **Frontend** (port 5173, proxies `/api` to the backend):
   ```
   cd frontend && npm install && npm run dev
   cd frontend && npm test         # unit tests (Jest)
   ```

5. **Formatting:** `make format` fixes formatting (ruff for Python, Prettier for the frontend). `make format-check` only reports, and CI runs it.

## Games

The playable games are Quick Match (processing speed), Drift (cognitive flexibility) and Missing Piece (logical reasoning). Sequence Recall and Odd One Out are in the catalog only.

**Drift** (`frontend/src/games/drift/`, page in `frontend/src/pages/DriftGamePage.jsx`) is mounted at `/drift/*` and needs login.

- `/drift` is the how-to-play tutorial, with a Start Game button.
- `/drift/play` is the game: 10 levels of 5 rounds each, with 5 lives for the whole game. Other paths go back to `/drift`.
- `/drift` also has an optional check-in (sleep, caffeine, stress, exercise). It is saved as the `check_in` of the session the next Start Game opens, the same way Quick Match's is.
- Plays are saved: one backend session per sitting (it ends when the player leaves `/drift/play` or closes the page), one game play per game, and one level attempt per finished level. The database score is the last level fully passed.
- The round count and the lives come from the game, so Drift's levels in `seed.sql` have no `trial_count` or `max_errors` settings. `time_limit` is the time allowed per round.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for conventions and how to add a new table.

## Quick Match (processing speed)

Use the site's existing login, then choose **Quick Match** in the navigation or visit
`/games/quick-match`. This game uses the shared `CurrentPlayerContext`, `RequireLogin`,
API wrappers and `/stats` page. Its own page contains instructions, gameplay and a short
end-of-game summary with a link to the shared stats.
Inspired by [Lumosity's Speed Match](https://www.lumosity.com/en/brain-games/speed-match/),
the player sees one symbol at a time and decides whether it matches the immediately
previous symbol. Left arrow / **Different** and right arrow / **Same** work on every
level. Buttons also support touch. Each level begins with an unscored reference symbol.

The seed catalog has 10 levels, with 12 comparisons per level and per-symbol deadlines
of 2000, 1200, 1100, 1000, 900, 800, 700, 600, 500 and 400 ms. Level 1 allows two errors,
and the others allow one. A wrong answer or timeout counts once. Passing all comparisons
within the error allowance unlocks the next level. Exceeding the allowance ends the game.
Stopping during a level records an unsuccessful attempt. Each sequence has an equal
number of matching and different comparisons, shuffled for each attempt.

Existing databases can load `backend/database/quick_match_catalog.sql` through the
MySQL client to add the levels and register the `trial_count` setting without rebuilding
the database. The script writes directly to the existing tables; it creates no tables
and requires no schema changes. It can be run again safely. New databases get
the same configuration from `seed.sql`. The game also supports the original two-level
catalog, using 12 comparisons when `trial_count` is absent. Settings are loaded from
the API and IDs are resolved from the catalog.

| Input/output | Tables and API |
|---|---|
| Player | Existing logged-in `player` from `CurrentPlayerContext` |
| Difficulty | `game`, `cognitive_domain`, `level`, `level_setting`, `setting_type` through `GET /api/games` and `GET /api/games/:id` |
| Start | Create one `session` and one `game_play` using their existing POST endpoints |
| Optional check-in | One `check_in` with sleep, caffeine, stress and exercise before the play |
| Level result | One `level_attempt` per attempted level, using `POST /api/game-plays/:id/attempts` |
| Finish | Finish the `game_play`, then end its `session` |
| Score | Read the highest level passed from `game_play_score` through the existing play API |

For Quick Match, `time_limit` applies to each comparison. `duration_ms` is the sum of
time spent answering comparisons, including timeouts, excluding the reference display,
transitions, feedback and API waits. `error_count` totals wrong answers and timeouts.
`started_at` is the UTC timestamp of the first answerable symbol. `passed` requires
completing all comparisons within the error allowance. Trial responses are aggregated
in the browser into these existing fields. The stats page's level table divides
`duration_ms` by the level's `trial_count` to show the average time per comparison.

Level results are saved before advancement. Failed writes offer a retry, and a readback
of the original attempt timestamp prevents duplicate results after a lost POST response.
Finishing can also be retried after a lost response. **Save and finish** makes the play
eligible for the existing stats. Navigating away or closing the page sends a best-effort
session close, matching the site's session lifecycle. The play stays unfinished and the
stats exclude it. If closing fails, the backend's stale-session cleanup handles it later.
The username-only login continues to be held in memory.

## Missing Piece (logical reasoning)

**Missing Piece** (`frontend/src/games/missing-piece/`, page in `frontend/src/pages/MissingPiecePage.jsx`)
is mounted at `/missing-piece/*` and needs login. Choose **Missing Piece** in the navigation.

- `/missing-piece` is the tutorial, with the optional check-in, the player's best score, **Start game** and **Practice**.
- `/missing-piece/play` is the scored run. Other paths go back to `/missing-piece`.
- `/missing-piece/practice` is untimed and saves nothing; the player can switch levels freely.

Each puzzle is a 3x3 grid of figures with the bottom-right piece missing. Every row follows the
same hidden rules, one per feature that changes (shape, count, size, shade or direction): a
progression (the same step along every row), a distribution of three (each row uses the same three
values in a different order), or arithmetic on the count (the third cell is the first two added or
subtracted). The player picks the missing piece from 4 or 8 choices with keys 1-8, a click or a tap.
The choices vary in two or three features, each split evenly across them, so the answer can't be
found from the choices alone. Inspired by Raven's Progressive Matrices and the matrix reasoning task
in Lumos Labs' NeuroCognitive Performance Test (NCPT); the figures, rules and puzzle generator are
the game's own.

The seed catalog has 10 levels of 3 puzzles each, with one error allowed per level. Levels 1-2 have
one rule and 4 choices; from level 3 there are 8 choices, and rules are added up to 4 per puzzle.
Distribution of three first appears on level 2 and arithmetic on level 5. The time per puzzle grows
from 20 s to 45 s; the intro tells the player that the time limit is part of the test. Passing a
level unlocks the next one, and a failed level ends the run. Points, streaks and the "new personal
best" message are shown during play only; they are not stored.

| Setting | Unit | Meaning |
|---|---|---|
| `time_limit` | ms | time allowed per puzzle; running out counts as an error |
| `max_errors` | errors | wrong answers and timeouts allowed while still passing the level |
| `trial_count` | trials | puzzles per level |
| `rule_count` | rules | hidden rules per puzzle, one per changing feature (1-4) |
| `rule_kinds` | kinds | 1 progression only, 2 adds distribution of three, 3 adds arithmetic |
| `option_count` | options | answer choices, 4 or 8 |

The values live in one level table that appears in both `seed.sql` and
`backend/database/missing_piece_catalog.sql`, between the `BEGIN`/`END Missing Piece level table`
comments. To tune the game, edit both copies; they must stay identical, and CI checks that the two
files give the same catalog.

Plays are saved the same way as Drift's: one backend session per sitting (the optional check-in is
saved with a newly opened session), one game play per run, and one level attempt per level played.
Quitting leaves the play unfinished, so the stats exclude it. The database score is the highest level
passed. Each attempt stores:

- `duration_ms`: the sum of the answer times for the level's puzzles; a timeout counts as the full `time_limit`.
- `error_count`: wrong answers plus timeouts. A level ends early once `error_count` exceeds `max_errors`.
- `passed`: every puzzle was answered with `error_count` at most `max_errors`.
- `started_at`: the UTC timestamp (with milliseconds) when the level's first puzzle could be answered.

The stats page's level table divides `duration_ms` by `trial_count` to show the average time per puzzle.

Existing databases can load `backend/database/missing_piece_catalog.sql` through the MySQL client to
add the `logical_reasoning` domain, the game, its setting types and its 10 levels without rebuilding
the database. It also gives the shared `time_limit`, `max_errors` and `trial_count` setting types
their game-neutral descriptions. The script resolves IDs by name, so they can differ from
`seed.sql`; it creates no tables, and it can be run again safely. New databases get the same catalog
from `seed.sql`, where the simulated players also have Missing Piece plays in about two thirds of their
sessions, `ada_lovelace` has three plays (one in a new session 5) and `alan_turing` has one.

For development, `npm run dev` also serves a puzzle gallery at `/dev/missing-piece-gallery`.

## API

Errors return `{error, details}` with 400 (validation), 404 (not found) or 409 (conflict, e.g. username taken or session already ended). Times are ISO 8601. Frontend wrappers for every endpoint are in `frontend/src/api/`.

**Players**

| Method | Path | Body / notes |
|---|---|---|
| GET | /api/players | |
| GET | /api/players/:id | |
| POST | /api/players | `{username, birthday, gender?, occupation?, education_level?}` |
| PATCH | /api/players/:id | any subset of `username, birthday, gender, occupation, education_level` |
| POST | /api/login | `{username}`; returns the player, or 404 if no player has that username. There are no passwords: the frontend keeps the logged-in player in memory (a refresh logs out). |

`gender` is one of `female, male, non_binary, other, prefer_not_to_say`. `occupation` is one of `student, technology, healthcare, education, business, trades, arts_media, service, retired, unemployed, other`. `education_level` is one of (lowest to highest) `less_than_high_school, high_school, some_college, associate, bachelor, master, doctorate`. `player_id`, `created_at` and `updated_at` are server-assigned.

**Game catalog** (read-only; edit through `seed.sql`)

| Method | Path | Body / notes |
|---|---|---|
| GET | /api/domains | |
| GET | /api/setting-types | names and units, e.g. `time_limit` (ms), `max_errors` |
| GET | /api/games | |
| GET | /api/games/:id | includes `levels`, each with a `settings` map such as `{"time_limit": 5000, "max_errors": 0}` |

**Sessions and check-ins**

| Method | Path | Body / notes |
|---|---|---|
| POST | /api/sessions | `{player_id}`; also tidies the player's other open sessions that have been quiet for 2 hours: one with a check-in or a finished play is ended at its last activity, any other is deleted (see [SCHEMA.md](SCHEMA.md)) |
| GET | /api/sessions/:id | |
| POST | /api/sessions/:id/end | 409 if already ended |
| GET | /api/players/:id/sessions | newest first |
| POST | /api/sessions/:id/check-in | `{hours_slept?, caffeine_drinks?, stress_level? (1-5), exercised_today?}`; one per session |
| GET | /api/sessions/:id/check-in | |

**Game plays and level attempts**

| Method | Path | Body / notes |
|---|---|---|
| POST | /api/game-plays | `{session_id, game_id}`; session must not have ended |
| GET | /api/game-plays/:id | includes `score` (highest level passed) |
| POST | /api/game-plays/:id/finish | 409 if already finished |
| GET | /api/sessions/:id/game-plays | |
| POST | /api/game-plays/:id/attempts | `{level_id, passed, duration_ms?, error_count?, started_at?}`; level must belong to the play's game; play must not be finished. The game decides `passed` from the level's settings. |
| GET | /api/game-plays/:id/attempts | in attempt order |

**Stats** (only finished plays count). All take optional `?from=YYYY-MM-DD&to=YYYY-MM-DD&game_id=N`; `to` includes that whole day.

| Method | Path | Returns |
|---|---|---|
| GET | /api/players/:id/stats/history | each play's score over time |
| GET | /api/players/:id/stats/summary | per game: plays, best and average score, last played |
| GET | /api/players/:id/stats/comparison | per game: the player's average vs. their age decade (e.g. `30-39`), group size, and `percentile` (% of others in the group with a lower average) |

**Cohort stats** compare a player with a filtered group of other players (their *cohort*). They take the same `from`, `to` and `game_id` filters as above, plus any of these cohort filters, combined with AND. With no filters, the cohort is every player. The player is always part of their own cohort.

| Filter | Example | Meaning |
|---|---|---|
| `gender`, `occupation`, `education_level` | `occupation=student,retired` | include only these values (comma-separated) |
| `education_min`, `education_max` | `education_min=bachelor` | education range, inclusive |
| `age_min`, `age_max` | `age_min=20&age_max=35` | current age range, inclusive |
| `match` | `match=age_group,occupation` | same value as the player; `age_group` is the same decade |
| `min_plays` | `min_plays=3` | a member counts for a game only after this many plays of it (default 1) |

| Method | Path | Returns |
|---|---|---|
| GET | /api/players/:id/stats/cohort/comparison | per game: the player's plays, average and best vs. the cohort's size and average, plus the player's rank and `percentile` |
| GET | /api/players/:id/stats/cohort/distribution | per game and best score reached: how many members have that best score, the percentile range (`percentile_low` to `percentile_high`) it covers, and `is_player_best` |
| GET | /api/players/:id/stats/cohort/breakdown | per game: the cohort split by `group_by` (`age_group`, `gender`, `occupation` (default) or `education_level`), with each group's size, average and rank, and `is_player_group` |
| GET | /api/players/:id/stats/cohort/learning-curve | per game and play number (1 to `max_play_number`, default 10): the player's score vs. the peer average on their play with the same number |
| GET | /api/players/:id/stats/cohort/conditions | per check-in factor (`sleep`, `caffeine`, `stress`, `exercise`) and bucket: plays and average completion (share of the game's levels passed) for the player and for peers |
| GET | /api/players/:id/stats/cohort/levels | per level the player attempted: attempts, pass rate, average errors and average time on passed attempts vs. the cohort, and the player's pass-rate percentile. Also the level's `settings` (every `level_setting` as `{name, value, unit}`) and its `trial_count` (`null` if the game doesn't store one). |

Percentages are 0-100. "Peers" means the cohort minus the player. The filtering is done by the `load_cohort` stored procedure (see [SCHEMA.md](SCHEMA.md)).
