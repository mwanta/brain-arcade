# Brain Arcade

MySQL + Flask (Python) + React (Vite). Database design: [SCHEMA.md](SCHEMA.md).

```
scripts/       db_rebuild.sh, db_backup.sh
backend/database/  schema.sql, seed.sql, backups/ (mysqldump output)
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
```

## Setup

1. **Credentials:** `cp backend/.env.example backend/.env` and set `DB_PASSWORD` (and `DB_USER` if not root).
2. **Database:** `./scripts/db_rebuild.sh` drops and recreates `brain_arcade` from `schema.sql` + `seed.sql`.
   - For a demo, log in as `maya_chen`: her seeded history fills every section of the stats page. `seed.sql` describes her and the other demo players (`leo_martins`, `omar_haddad`, `priya_nair`).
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

**Drift** (`frontend/src/games/drift/`, page in `frontend/src/pages/DriftGamePage.jsx`) is mounted at `/drift/*` and needs login.

- `/drift` is the how-to-play tutorial, with a Start Game button.
- `/drift/play` is the game: 10 levels of 5 rounds each, with 5 lives for the whole game. Other paths go back to `/drift`.
- `/drift` also has an optional check-in (sleep, caffeine, stress, exercise). It is saved as the `check_in` of the session the next Start Game opens, the same way Quick Match's is.
- Plays are saved: one backend session per sitting (it ends when the player leaves `/drift/play` or closes the page), one game play per game, and one level attempt per finished level. The database score is the last level fully passed.
- The round count and the lives come from the game, so Drift's levels in `seed.sql` have no `trial_count` or `max_errors` settings. `time_limit` is the time allowed per round.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for conventions and how to add a new table.

## Matrix (memory)

**Matrix** (`frontend/src/games/matrix/`, page in `frontend/src/pages/MatrixPage.jsx`) is
mounted at `/games/matrix/*` and needs login. Tiles on a 3×3 board each have their own color.

- `/games/matrix` is the how-to-play tutorial, with a Start Game button.
- `/games/matrix/play` is the game. One tile lights up and the player taps it. Each round lights the
  same pattern plus one new tile, and the player taps the whole pattern back in order. The game is endless: it
  ends at the first wrong tile, or when a round's time runs out. The score shown is the longest pattern tapped back.
- `time_limit` is the time to tap back each round: the level's for rounds up to its `sequence_length`, then the last
  level's. `max_errors` is not used, since one wrong tile ends the game.
- The catalog's levels (game 1) are milestones for the saved stats only. Finishing the round whose length is a
  level's `sequence_length` (3, 5 and 7) saves that level as passed, and failing before it saves it as failed, so
  the levels' lengths must grow. One session and game play per game, like Quick Match. The database score is the
  last milestone passed, so stats top out at level 3 even though the game keeps going.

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

## Signal Lights (attention)

Choose **Signal Lights** in the navigation or visit `/games/signal-lights` (login required).
A row of traffic lights appears and one has a white outline. Press the arrow for the lamp lit on
that light: <kbd>←</kbd> top (red by default), <kbd>↓</kbd> middle (yellow) or <kbd>→</kbd> bottom
(green). The other lights are decoys, and many of them show a different signal.

Players pick the three lamp colours on the start page, from ready-made sets or one lamp at a
time. Colours that look too alike can't be combined, so the choice doesn't change how hard the
game is much, and the lamp's position always gives the answer. The choice is kept in the
browser's `localStorage` per player, not in the database.

Code is in `frontend/src/games/signal-lights/`, and the page is `frontend/src/pages/SignalLightsPage.jsx`.
It follows Quick Match's layout and reuses its `QuickMatchRun` for the session, game play
and level attempt lifecycle, and the shared `SessionCheckIn` for the optional check-in.

The seed catalog has 10 levels of 12 rounds each. The three lamps are the answer
equally often in each level, shuffled, and the target sits at a random position in the row. Levels get harder in
three ways, all from `level_setting`:

| Setting | Level 1 → 10 |
|---|---|
| `light_count` (lights in the row) | 3 → 9 |
| `decoy_ratio` (share of the other lights showing a different signal) | 0.25 → 0.85 |
| `time_limit` (ms per round) | 2000 → 800 |

Passing a level plays a short celebration with one light per level passed. It never delays the
buttons, and players who ask their system for reduced motion see it without the animation.

Level 1 allows two errors, the others one. A wrong answer or timeout counts once.
`duration_ms` and `error_count` are recorded the same way as Quick Match.

## Lookalikes (memory)

Lookalikes (`frontend/src/games/lookalikes/`, page in `frontend/src/pages/LookalikesPage.jsx`) is a recognition-memory game in the *memory* domain, with an original set of creatures. It is mounted at `/lookalikes` (landing page, how to play, best score, memory-age card), `/lookalikes/play`, `/lookalikes/tutorial` and `/lookalikes/practice`, needs login, and has the same optional check-in as the other games.

**Playing.** Creatures appear one at a time. For each one press **New** (not seen before), **Seen** (an exact repeat of an earlier creature) or **Lookalike** (a near-twin of an earlier one: one to three parts changed, never the colour). Keys `1/2/3` or `N/L/S` work, and so do the buttons. A level is 20-28 creatures; a wrong answer or a timeout is a *slip*, and a level allows 3 (4 on level 3). When the slips pass that the level is marked missed, but it is still played to the end, because every answer feeds the memory reading. The run ends after the first missed level. The score is the last level passed. Practice mode is untimed, gives feedback after every answer and is never saved.

**Levels** (from the catalog: `GET /api/games/:id`; the frontend finds the game by the name `Lookalikes` and reads every value below, so nothing is hard-coded):

| Level | trial_count | repeat_count | lure_count | lag_min | lag_max | lure_bin_min | lure_bin_max | close_lure_count | family_count | time_limit (ms) | max_errors |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 20 | 4 | 4 | 2 | 5 | 5 | 5 | 4 | 6 | 4000 | 3 |
| 2 | 20 | 4 | 4 | 2 | 6 | 4 | 5 | 2 | 6 | 4000 | 3 |
| 3 | 22 | 4 | 5 | 3 | 8 | 4 | 4 | 5 | 5 | 3500 | 3 |
| 4 | 22 | 4 | 5 | 3 | 9 | 3 | 4 | 2 | 5 | 3500 | 3 |
| 5 | 24 | 5 | 5 | 4 | 10 | 3 | 3 | 5 | 4 | 3500 | 3 |
| 6 | 24 | 5 | 5 | 4 | 12 | 2 | 3 | 3 | 4 | 3500 | 3 |
| 7 | 26 | 5 | 6 | 5 | 13 | 2 | 2 | 6 | 3 | 3500 | 3 |
| 8 | 26 | 5 | 6 | 6 | 15 | 1 | 2 | 3 | 3 | 3500 | 3 |
| 9 | 28 | 6 | 6 | 6 | 16 | 1 | 2 | 4 | 2 | 3500 | 3 |
| 10 | 28 | 6 | 6 | 7 | 18 | 1 | 1 | 6 | 2 | 3500 | 3 |

`lag` is the number of creatures between a creature and its repeat or lookalike (`trial_number - ref_trial - 1`) and is drawn from `lag_min`-`lag_max`; the first `lag_min` creatures are all new (the opening). A lookalike's *bin* is how close it is to its source, from 1 (nearly identical) to 5 (clearly different); `close_lure_count` lookalikes use `lure_bin_min`, the rest `lure_bin_max`. Every level also has 4 *foils*, new creatures that never come back (`trial_count - 2 * (repeat_count + lure_count)`). `time_limit` is the answer window per creature.

**What is saved.** One `game_play` per run and one `level_attempt` per level played (`error_count` = slips, `duration_ms` = answering time with each timeout counted as the full window), plus one `trial` row per creature, posted when the level ends through `POST /api/game-plays/:id/attempts/:attempt_id/trials`. Saving is retry-safe: the page reads the attempts back before posting again, and a trial resend that is identical returns 200.

**Scores** (per level attempt and per play, from the `recognition_attempt_score` and `recognition_play_score` views). Rates use answered trials only; timeouts are counted separately. "Eligible new" means a new creature after the level's opening (`trial_number > lag_min`).

- `REC = p(seen | repeat) - p(seen | eligible new)`: plain recognition.
- `LDI = p(lookalike | lookalike trial) - p(lookalike | eligible new)`: the lure discrimination index, the detail-memory score. `rec_all` and `ldi_all` use every new creature instead.
- `bias = p(lookalike | repeat) - p(lookalike | new)`: a tendency to call everything a lookalike.

Play totals are sums of the counts across the play's levels, with the rates recomputed from the sums.

**Memory age** (`GET /api/players/:id/stats/memory-age`, shown on the Lookalikes page and summary). Each lookalike answer is modelled as a Rasch-type logistic: `P(lookalike) = sigmoid(ability - difficulty)`, where the difficulty of each cell (bin 1-5 by lag band 2-5, 6-10, 11-18) comes from the other players' answers. A play's *detail ability* is its maximum-a-posteriori estimate (prior `N(0, 1.5^2)`), turned into a *detail score* `s` = the chance of catching a medium lookalike. The norm is a quadratic (or, if it would not decline, a straight line) fit of `s` on age over every other player's first three valid plays, after removing a practice effect. The memory age is the age at which that curve equals the player's mean `s` over their last five valid plays within 180 days, with an 80% range; below the curve's value at 22 it reads "22 or younger", and it is clamped to the norm's oldest age. A play is excluded as *invalid* when REC < 0.40, bias is high (> 0.30, or more than 25% lookalike answers to new creatures), more than 15% of trials timed out, or it has fewer than 10 answered lookalikes. Sleep under 6 hours, stress 4 or more and 3 or more caffeinated drinks are shown as context. Limits: this is an estimate from a game for tracking your own trends, **not a medical or diagnostic test**. The norm is provisional: it has no clinical validation, and the seeded plays are simulated from `frontend/src/games/lookalikes/responseModel.json`, a literature-shaped model rather than measured data. A single play swings with sleep, stress and focus, so the status is `provisional` until 3 valid plays and `norms_not_ready` until 20 other players have valid plays.

**Catalog script.** `backend/database/lookalikes_catalog.sql` adds the `trial` table, the `rate_difference` function, the two recognition views and the Lookalikes catalog (game, setting types `repeat_count` ... `family_count`, 10 levels and their settings) to an existing database, with `mysql brain_arcade < backend/database/lookalikes_catalog.sql`. It can be run again safely, resolves ids by name, and never changes shared rows (the memory domain and `time_limit`, `max_errors` and `trial_count` are only added when missing). Its schema block and level table are copies of the marked blocks in `schema.sql` and `seed.sql`; CI diffs them and checks that the script gives the same catalog as `seed.sql`. `seed.sql` also holds simulated Lookalikes plays (play ids `1000000 + session_id`) for about half of the simulated players' sessions, so the memory-age norm has data.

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

**Lookalikes** (trials and memory age)

| Method | Path | Body / notes |
|---|---|---|
| POST | /api/game-plays/:play_id/attempts/:attempt_id/trials | `{trials: [{trial_number, trial_type, stimulus, ref_trial?, similarity?, response?, correct, onset_ms, rt_ms?, input?}, ...]}` for one whole level. 201 with the rows, or 200 for an identical resend. 409 if different trials are already stored, the play is finished, or the incorrect rows differ from the attempt's `error_count`; 404 if the attempt is not in that play; 400 on validation errors (rows numbered 1..N, `ref_trial` pointing to an earlier new row, `similarity` 1-5 on lookalike trials only, `correct` matching the response, `rt_ms` null exactly on a timeout). |
| GET | /api/game-plays/:play_id/attempts/:attempt_id/trials | the rows in `trial_number` order, each with its derived `lag` |
| GET | /api/game-plays/:id/recognition | the play's `rec`, `ldi`, `rec_all`, `ldi_all`, `bias` and counts, per level, per lookalike bin and per lag band |
| GET | /api/players/:id/stats/memory-age?game_id=N | the player's memory-age reading (status, estimate and 80% range, gap to real age, detail score, latest play, change, trend, history, check-in effects) and the norm it was read against; see the Lookalikes section |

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
