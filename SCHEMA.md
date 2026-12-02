# Schema

The `brain_arcade` MySQL database, as defined in [backend/database/schema.sql](backend/database/schema.sql). Eleven tables in 3NF (and BCNF), one view, four triggers, plus the Lookalikes function and views described at the end.

> Keep this file in sync with `schema.sql`. GitHub and VS Code (with a Mermaid extension) render the diagram below.

```mermaid
erDiagram
    player ||--o{ session : starts
    session ||--o| check_in : "begins with"
    session ||--o{ game_play : includes
    cognitive_domain ||--o{ game : "measured by"
    game ||--o{ game_play : "played as"
    game ||--o{ level : has
    game_play ||--o{ level_attempt : contains
    level ||--o{ level_attempt : "attempted in"
    level_attempt ||--o{ trial : records
    level ||--o{ level_setting : "configured by"
    setting_type ||--o{ level_setting : defines

    player {
        int player_id PK
        varchar username UK
        date birthday
        enum gender "nullable"
        datetime created_at
        datetime updated_at "auto-updates"
    }
    session {
        int session_id PK
        int player_id FK
        datetime started_at
        datetime ended_at "null while in progress"
    }
    check_in {
        int check_in_id PK
        int session_id FK, UK "one per session"
        decimal hours_slept "0 to 24"
        int caffeine_drinks ">= 0"
        tinyint stress_level "1 to 5"
        bool exercised_today
    }
    cognitive_domain {
        int domain_id PK
        varchar name UK "memory, attention, ..."
        text description
    }
    game {
        int game_id PK
        int domain_id FK
        varchar name UK
        text instructions
    }
    level {
        int level_id PK
        int game_id FK "UK with level_number"
        int level_number "UK with game_id, >= 1"
    }
    setting_type {
        int setting_type_id PK
        varchar name UK "sequence_length, time_limit, max_errors, ..."
        varchar unit "items, ms, errors, ..."
        text description
    }
    level_setting {
        int level_id PK, FK
        int setting_type_id PK, FK
        decimal setting_value
    }
    game_play {
        int play_id PK
        int session_id FK
        int game_id FK
        datetime started_at
        datetime finished_at "null while in progress"
    }
    level_attempt {
        int attempt_id PK
        int play_id FK
        int level_id FK
        datetime started_at "millisecond precision"
        bool passed
        int duration_ms ">= 0"
        int error_count ">= 0"
    }
    trial {
        int attempt_id PK, FK
        smallint trial_number PK "1..N in the order shown"
        varchar trial_type "new, repeat, lure"
        varchar stimulus "creature code"
        smallint ref_trial "earlier trial repeated or resembled"
        tinyint similarity "lure bin 1-5"
        varchar response "new, seen, lookalike; null = timeout"
        bool correct
        int onset_ms "ms after the level start"
        int rt_ms "null on a timeout"
        varchar input "key, click, tap"
    }
```

## Relationships

| Parent → child | Cardinality | On parent delete |
|---|---|---|
| player → session | 1 to 0..N | cascade |
| session → check_in | 1 to 0..1 | cascade |
| session → game_play | 1 to 0..N | cascade |
| cognitive_domain → game | 1 to 0..N | restrict |
| game → level | 1 to 0..N | restrict |
| game → game_play | 1 to 0..N | restrict |
| game_play → level_attempt | 1 to 0..N | cascade |
| level_attempt → trial | 1 to 0..N | cascade |
| level → level_attempt | 1 to 0..N | restrict |
| level → level_setting | 1 to 0..N | cascade |
| setting_type → level_setting | 1 to 0..N | restrict |

Data a player generates (sessions, check-ins, plays, attempts) is deleted with the player. Catalog rows (domains, games, levels, setting types) can't be deleted while anything references them.

## Constraints

- **Unique:** `player.username`, `cognitive_domain.name`, `game.name`, `setting_type.name`, `check_in.session_id`, `level (game_id, level_number)`.
- **Checks:**
  - `ended_at >= started_at` on `session`, and `finished_at >= started_at` on `game_play`;
  - `check_in`: `hours_slept` 0–24, `caffeine_drinks` ≥ 0, `stress_level` 1–5;
  - `level.level_number` ≥ 1;
  - `level_attempt`: `duration_ms` and `error_count` ≥ 0;
  - `trial`: `trial_number` ≥ 1, `ref_trial` between 1 and `trial_number` - 1, `similarity` 1–5, `onset_ms` and `rt_ms` ≥ 0, and `response` and `rt_ms` are both null or both set.
- **Primary key:** `trial (attempt_id, trial_number)`.
- **Index:** `level_attempt (play_id, started_at)`, for listing a play's attempts in order.

## Design notes

- **Level difficulty and pass rules live in `level_setting`.** Each level's `sequence_length`, `time_limit`, `max_errors` and so on are rows, not columns, so new kinds of settings need no schema change.
- **`level_attempt.passed` is stored, not derived.** It's the outcome judged against the level's settings at play time, so changing a level's settings later doesn't rewrite history.
- **`game_play` has no `player_id`.** The player is reached through `session`; storing it again would break 3NF.
- **`trial` rows are one level's answers (Lookalikes).** Lag (`trial_number - ref_trial - 1`) and whether a new creature is *eligible* (it comes after the level's opening: `trial_number` > the level's `lag_min` setting) are derived, not stored, so a settings change cannot disagree with the rows. Times are millisecond offsets from the level start, not timestamps, so they do not depend on the server's time zone. The allowed values of `trial_type`, `response` and `input` are enforced in `models/trial.py`, like the other enums. `level_attempt.error_count` equals the number of incorrect trials, which the API checks when trials are saved. The `trial` table and the views below live in one marked block of `schema.sql` that `backend/database/lookalikes_catalog.sql` repeats for existing databases.
- **Abandoned sessions are tidied when the player starts a new one.** A session that is still open after 2 hours with no activity (it starting, or a play starting or finishing) is ended at its last activity if it has a check-in or a finished play, and deleted otherwise. This is done in `SessionHandler.start_session`; there is no schema change.

## View: `game_play_score`

One row per game play: `play_id, session_id, game_id, score`. The score is the highest `level_number` passed in that play, or 0 if none was passed. It's computed, never stored.

## Triggers

A level attempt's level must belong to the same game as its game play:

| Trigger | Table / event | Rejects |
|---|---|---|
| `trg_level_attempt_same_game_insert` | `level_attempt` BEFORE INSERT | a level from a different game than the play |
| `trg_level_attempt_same_game_update` | `level_attempt` BEFORE UPDATE | the same, on update |
| `trg_game_play_game_locked` | `game_play` BEFORE UPDATE | changing `game_id` once the play has attempts |
| `trg_level_game_locked` | `level` BEFORE UPDATE | changing `game_id` once the level has attempts |

The last two stop the rule being broken after the fact by moving a play or level to another game.

## Lookalikes: function and views

`rate_difference(hits, n, fa, n_fa)` is `hits / n - fa / n_fa`, or NULL when either count is 0.

| View | Rows | Columns |
|---|---|---|
| `recognition_attempt_score` | one per level attempt that has trials | `attempt_id, play_id, level_id, lag_min` (the level's `lag_min` setting, 0 if missing); counts of answered trials (`n_new`, `n_new_eligible`, `new_seen`, `new_lookalike`, `new_eligible_seen`, `new_eligible_lookalike`, `n_repeat`, `repeat_seen`, `repeat_lookalike`, `n_lure`, `lure_lookalike`) and `timeouts`; and the rates `rec`, `ldi` (against eligible new trials), `rec_all`, `ldi_all` (against all new trials) and `bias` |
| `recognition_play_score` | one per play | the same counts summed over the play's attempts, with the rates recomputed from the sums (never averaged across levels) |

Timeouts (`response` NULL) are left out of every rate and counted in `timeouts`.
