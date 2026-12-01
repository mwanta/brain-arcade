import pytest

from internal.errors import ValidationError
from internal.models.trial import (
    EXPECTED,
    CreateTrialRequest,
    RecordedTrials,
    RecordTrialsRequest,
    Trial,
)


def row(number, kind="new", response="correct", ref=None, similarity=None, **overrides):
    """A valid row; response="correct" answers it correctly, None is a timeout."""
    if response == "correct":
        response = EXPECTED[kind]
    values = {
        "trial_number": number,
        "trial_type": kind,
        "stimulus": f"1-{number:017d}",
        "ref_trial": ref,
        "similarity": similarity,
        "response": response,
        "correct": response == EXPECTED[kind],
        "onset_ms": 1500 * (number - 1),
        "rt_ms": None if response is None else 700,
        "input": None if response is None else "key",
    }
    return {**values, **overrides}


def level_rows():
    """new, new, new, repeat of 1, lure of 2 (bin 3), timeout on a new trial."""
    return [
        row(1),
        row(2),
        row(3),
        row(4, "repeat", ref=1),
        row(5, "lure", ref=2, similarity=3),
        row(6, response=None),
    ]


def errors_for(rows):
    with pytest.raises(ValidationError) as exc:
        RecordTrialsRequest.parse({"trials": rows})
    return exc.value.details


def test_parses_a_valid_level():
    req = RecordTrialsRequest.parse({"trials": level_rows()})
    assert [t.trial_number for t in req.trials] == [1, 2, 3, 4, 5, 6]
    assert req.trials[4] == CreateTrialRequest(
        5, "lure", "1-00000000000000005", 2, 3, "lookalike", True, 6000, 700, "key"
    )
    assert req.trials[5].response is None and req.trials[5].correct is False
    assert req.incorrect_count == 1
    assert RecordTrialsRequest.from_json({"trials": level_rows()}) == req


@pytest.mark.parametrize("payload", [None, [], "x"])
def test_body_must_be_an_object(payload):
    with pytest.raises(ValidationError):
        RecordTrialsRequest.parse(payload)


@pytest.mark.parametrize("trials", [None, [], "rows", {"0": {}}, [row(1)] * 101])
def test_needs_a_list_of_1_to_100_trials(trials):
    with pytest.raises(ValidationError) as exc:
        RecordTrialsRequest.parse({"trials": trials})
    assert set(exc.value.details) == {"trials"}


def test_accepts_100_trials():
    rows = [row(n) for n in range(1, 101)]
    assert len(RecordTrialsRequest.parse({"trials": rows}).trials) == 100


def test_rows_must_be_objects():
    assert errors_for([row(1), "x"]) == {"trials[1]": "Must be an object"}


def test_trials_are_numbered_1_to_n_in_order():
    rows = level_rows()
    rows[1]["trial_number"], rows[2]["trial_number"] = 3, 2
    assert set(errors_for(rows)) >= {"trials[1].trial_number", "trials[2].trial_number"}
    assert set(errors_for([row(2)])) == {"trials[0].trial_number"}


def test_required_fields():
    details = errors_for([{"trial_number": 1}])
    assert set(details) == {
        "trials[0].trial_type",
        "trials[0].stimulus",
        "trials[0].correct",
        "trials[0].onset_ms",
    }
    assert details["trials[0].trial_type"] == "Required"


@pytest.mark.parametrize(
    "name, value",
    [
        ("trial_type", "foil"),
        ("response", "maybe"),
        ("input", "voice"),
        ("stimulus", "has space"),
        ("stimulus", "x" * 51),
        ("stimulus", 12),
        ("onset_ms", -1),
        ("onset_ms", 1.5),
        ("rt_ms", 600_001),
        ("rt_ms", -5),
        ("correct", "yes"),
        ("trial_number", True),
    ],
)
def test_field_formats(name, value):
    rows = level_rows()
    rows[0][name] = value
    details = errors_for(rows)
    assert f"trials[0].{name}" in details
    if name not in ("trial_number", "trial_type"):  # these also break trial 4's reference to trial 1
        assert set(details) == {f"trials[0].{name}"}


def test_stimulus_allows_code_characters():
    rows = [row(1, stimulus="1-0123:abc_DEF.9")]
    assert RecordTrialsRequest.parse({"trials": rows}).trials[0].stimulus == "1-0123:abc_DEF.9"


def test_repeats_and_lures_need_an_earlier_new_trial():
    assert errors_for([row(1), row(2, "repeat")]) == {"trials[1].ref_trial": "Required for a repeat trial"}
    assert "trials[1].ref_trial" in errors_for([row(1), row(2, "lure", ref=3, similarity=2), row(3)])
    assert "trials[0].ref_trial" in errors_for([row(1, "repeat", ref=1)])
    not_new = [row(1), row(2, "repeat", ref=1), row(3, "lure", ref=2, similarity=1)]
    assert errors_for(not_new) == {"trials[2].ref_trial": "Must refer to a new trial"}


def test_each_new_trial_is_referred_to_at_most_once():
    rows = [row(1), row(2), row(3, "repeat", ref=1), row(4, "lure", ref=1, similarity=4)]
    assert set(errors_for(rows)) == {"trials[3].ref_trial"}


def test_new_trials_have_no_ref_trial():
    assert set(errors_for([row(1), row(2, ref=1)])) == {"trials[1].ref_trial"}


def test_similarity_only_and_always_on_lures():
    assert set(errors_for([row(1), row(2, "lure", ref=1)])) == {"trials[1].similarity"}
    assert set(errors_for([row(1), row(2, "repeat", ref=1, similarity=2)])) == {"trials[1].similarity"}
    assert set(errors_for([row(1, similarity=1)])) == {"trials[0].similarity"}
    assert set(errors_for([row(1), row(2, "lure", ref=1, similarity=6)])) == {"trials[1].similarity"}


def test_onsets_strictly_increase():
    rows = level_rows()
    rows[3]["onset_ms"] = rows[2]["onset_ms"]
    assert set(errors_for(rows)) == {"trials[3].onset_ms"}
    rows[0]["onset_ms"] = 0
    rows[1]["onset_ms"] = 0
    assert "trials[1].onset_ms" in errors_for(rows)


def test_rt_is_null_exactly_on_timeouts():
    assert set(errors_for([row(1, rt_ms=None)])) == {"trials[0].rt_ms"}
    assert set(errors_for([row(1, response=None, rt_ms=900)])) == {"trials[0].rt_ms"}


def test_correct_must_match_the_response():
    assert set(errors_for([row(1, correct=False)])) == {"trials[0].correct"}
    assert set(errors_for([row(1), row(2, "repeat", "lookalike", ref=1, correct=True)])) == {
        "trials[1].correct"
    }
    assert set(errors_for([row(1, response=None, correct=True)])) == {"trials[0].correct"}
    wrong = RecordTrialsRequest.parse({"trials": [row(1), row(2, "lure", "seen", ref=1, similarity=5)]})
    assert wrong.incorrect_count == 1


def test_reports_every_error_at_once():
    rows = level_rows()
    rows[0]["trial_type"] = "bad"
    rows[3]["ref_trial"] = None
    rows[5]["rt_ms"] = 10
    assert set(errors_for(rows)) == {"trials[0].trial_type", "trials[3].ref_trial", "trials[5].rt_ms"}


def test_create_trial_request_from_json():
    assert CreateTrialRequest.from_json(row(1)).trial_number == 1
    with pytest.raises(ValidationError) as exc:
        CreateTrialRequest.from_json({"trial_number": 0})
    assert {"trial_number", "trial_type"} <= set(exc.value.details)


def test_trial_to_json_adds_lag():
    lure = Trial(7, 9, "lure", "1-x", 3, 2, None, False, 12000, None, None)
    assert lure.lag == 5
    assert lure.to_json() == {
        "attempt_id": 7,
        "trial_number": 9,
        "trial_type": "lure",
        "stimulus": "1-x",
        "ref_trial": 3,
        "similarity": 2,
        "response": None,
        "correct": False,
        "onset_ms": 12000,
        "rt_ms": None,
        "input": None,
        "lag": 5,
    }
    assert Trial(7, 1, "new", "1-y", None, None, "new", 1, 0, 650, "tap").to_json()["lag"] is None


def test_request_rows_become_trials_with_the_same_values():
    req = RecordTrialsRequest.parse({"trials": level_rows()})
    trials = [t.to_trial(3) for t in req.trials]
    assert [t.values() for t in trials] == [t.values() for t in req.trials]
    assert RecordedTrials(trials, created=True).to_json()[3]["lag"] == 2
