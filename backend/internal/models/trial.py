"""Trial models: one row per answer in a level (Lookalikes stores every creature shown).

A level's trials are sent together, once the level ends, as `RecordTrialsRequest`.
`lag` (trials between a repeat or lure and the trial it refers to) is derived, not stored.
"""

import re
from dataclasses import dataclass
from typing import Optional

from internal.errors import ValidationError
from internal.models.fields import bool_field, choice_field, int_field

TRIAL_TYPES = ("new", "repeat", "lure")
RESPONSES = ("new", "seen", "lookalike")
INPUTS = ("key", "click", "tap")
# The correct response for each trial type.
EXPECTED = {"new": "new", "repeat": "seen", "lure": "lookalike"}
MAX_TRIALS = 100
MAX_RT_MS = 600_000
FIELDS = (
    "trial_number",
    "trial_type",
    "stimulus",
    "ref_trial",
    "similarity",
    "response",
    "correct",
    "onset_ms",
    "rt_ms",
    "input",
)
_STIMULUS_RE = re.compile(r"^[A-Za-z0-9_.:-]{1,50}$")


@dataclass(frozen=True)
class Trial:
    attempt_id: int
    trial_number: int
    trial_type: str
    stimulus: str
    ref_trial: Optional[int]
    similarity: Optional[int]
    response: Optional[str]  # None = timeout
    correct: bool
    onset_ms: int  # ms after the level started
    rt_ms: Optional[int]
    input: Optional[str]

    @property
    def lag(self):
        """Trials shown between this one and the one it refers to (None for new trials)."""
        return None if self.ref_trial is None else self.trial_number - self.ref_trial - 1

    def values(self):
        """The fields a client sends, in FIELDS order (used to compare a resend)."""
        return tuple(getattr(self, name) for name in FIELDS)

    def to_json(self):
        return {
            "attempt_id": self.attempt_id,
            "trial_number": self.trial_number,
            "trial_type": self.trial_type,
            "stimulus": self.stimulus,
            "ref_trial": self.ref_trial,
            "similarity": self.similarity,
            "response": self.response,
            "correct": bool(self.correct),
            "onset_ms": self.onset_ms,
            "rt_ms": self.rt_ms,
            "input": self.input,
            "lag": self.lag,
        }


@dataclass(frozen=True)
class RecordedTrials:
    """Result of saving a level's trials: `created` is False when an identical resend was
    accepted again (the route answers 200 instead of 201)."""

    trials: list
    created: bool

    def to_json(self):
        return [t.to_json() for t in self.trials]


@dataclass(frozen=True)
class CreateTrialRequest:
    """One row of a RecordTrialsRequest. `from_json` checks a single row's field formats;
    the rules that compare rows (numbering, references, onsets) live in RecordTrialsRequest."""

    trial_number: int
    trial_type: str
    stimulus: str
    ref_trial: Optional[int]
    similarity: Optional[int]
    response: Optional[str]
    correct: bool
    onset_ms: int
    rt_ms: Optional[int]
    input: Optional[str]

    @classmethod
    def from_json(cls, payload):
        if not isinstance(payload, dict):
            raise ValidationError("Request body must be a JSON object")
        values, errors = _parse_row(payload)
        if errors:
            raise ValidationError("Invalid trial", errors)
        return cls(**values)

    def values(self):
        return tuple(getattr(self, name) for name in FIELDS)

    def to_trial(self, attempt_id):
        return Trial(attempt_id, *self.values())


@dataclass(frozen=True)
class RecordTrialsRequest:
    """Body of POST /api/game-plays/<play_id>/attempts/<attempt_id>/trials: {"trials": [row, ...]}
    for one whole level. Errors are keyed `trials[i].field` (i counts from 0)."""

    trials: tuple

    @classmethod
    def parse(cls, payload):
        if not isinstance(payload, dict):
            raise ValidationError("Request body must be a JSON object")
        rows = payload.get("trials")
        if not isinstance(rows, list) or not 1 <= len(rows) <= MAX_TRIALS:
            raise ValidationError("Invalid data", {"trials": f"Must be a list of 1-{MAX_TRIALS} trials"})

        errors, parsed = {}, []
        for i, raw in enumerate(rows):
            if not isinstance(raw, dict):
                errors[f"trials[{i}]"] = "Must be an object"
                parsed.append(None)
                continue
            values, row_errors = _parse_row(raw)
            errors.update({f"trials[{i}].{name}": msg for name, msg in row_errors.items()})
            parsed.append(values)
        _check_rows(parsed, errors)
        if errors:
            raise ValidationError("Invalid trials", errors)
        return cls(tuple(CreateTrialRequest(**values) for values in parsed))

    from_json = parse

    @property
    def incorrect_count(self):
        return sum(1 for t in self.trials if not t.correct)


# ---- parsing helpers --------------------------------------------------------


def _parse_stimulus(raw):
    if not isinstance(raw, str) or not _STIMULUS_RE.match(raw):
        raise ValueError("Must be 1-50 characters: letters, numbers, _ . : -")
    return raw


_ROW_PARSERS = {
    "trial_number": int_field(min_value=1, max_value=MAX_TRIALS),
    "trial_type": choice_field(TRIAL_TYPES),
    "stimulus": _parse_stimulus,
    "ref_trial": int_field(min_value=1, max_value=MAX_TRIALS),
    "similarity": int_field(min_value=1, max_value=5),
    "response": choice_field(RESPONSES),
    "correct": bool_field(),
    "onset_ms": int_field(min_value=0),
    "rt_ms": int_field(min_value=0, max_value=MAX_RT_MS),
    "input": choice_field(INPUTS),
}
_REQUIRED = ("trial_number", "trial_type", "stimulus", "correct", "onset_ms")


def _parse_row(raw):
    """Field formats of one row -> (values, {field: message}). Missing/empty values are None."""
    values, errors = {}, {}
    for name, parser in _ROW_PARSERS.items():
        value = raw.get(name)
        if value is None or value == "":
            values[name] = None
            if name in _REQUIRED:
                errors[name] = "Required"
            continue
        try:
            values[name] = parser(value)
        except ValueError as exc:
            values[name] = None
            errors[name] = str(exc)
    return values, errors


def _check_rows(rows, errors):
    """Rules within a row (types, answers) and across rows (numbering, references, onsets).
    Adds to `errors`; a field that already failed its format check is not checked again."""
    by_number, referenced = {}, set()
    previous_onset = None
    for i, row in enumerate(rows):
        if row is None:
            continue

        def fail(name, message, i=i):
            errors.setdefault(f"trials[{i}].{name}", message)

        number, kind = row["trial_number"], row["trial_type"]
        if number is not None and number != i + 1:
            fail("trial_number", f"Must be {i + 1}: trials are numbered 1..N in order")

        ref = row["ref_trial"]
        if kind == "new" and ref is not None:
            fail("ref_trial", "Must be null for a new trial")
        elif kind in ("repeat", "lure") and f"trials[{i}].ref_trial" not in errors:
            target = by_number.get(ref)
            if ref is None:
                fail("ref_trial", f"Required for a {kind} trial")
            elif ref >= i + 1 or target is None:
                fail("ref_trial", "Must be the number of an earlier trial")
            elif target["trial_type"] != "new":
                fail("ref_trial", "Must refer to a new trial")
            elif ref in referenced:
                fail("ref_trial", f"Trial {ref} is already referred to by another trial")
            else:
                referenced.add(ref)

        similarity = row["similarity"]
        if kind == "lure" and similarity is None:
            fail("similarity", "Required for a lure trial (1-5)")
        elif kind in ("new", "repeat") and similarity is not None:
            fail("similarity", "Must be null unless the trial is a lure")

        onset = row["onset_ms"]
        if onset is not None:
            if previous_onset is not None and onset <= previous_onset:
                fail("onset_ms", "Must be later than the previous trial's onset_ms")
            previous_onset = onset

        response, rt = row["response"], row["rt_ms"]
        if (response is None) != (rt is None) and f"trials[{i}].response" not in errors:
            fail("rt_ms", "Must be null exactly when response is null (a timeout)")

        correct = row["correct"]
        if kind in EXPECTED and correct is not None and f"trials[{i}].response" not in errors:
            if correct != (response == EXPECTED[kind]):
                fail("correct", f"Must be {str(response == EXPECTED[kind]).lower()} for this response")

        if number is not None and number == i + 1:
            by_number[number] = row
