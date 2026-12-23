"""The practice exam itself. A real model takes it by hand (evals/run.py); this checks the examiner."""

import json
from typing import Any, cast

from evals.run import CASES, Trip, problems


class Paper:
    """Only what the examiner looks at."""

    def __init__(self, saved: int = 3) -> None:
        self._saved = saved
        self.names = {"m0": "Utkarsh", "m1": "Pranay"}

    def saved(self) -> int:
        return self._saved


def mark(case: dict[str, Any], answer: dict[str, Any], saved: int = 3) -> list[str]:
    return problems(case, {"lookedAt": []} | answer, cast(Trip, Paper(saved)), 3)


def test_every_question_is_readable_and_has_its_own_name() -> None:
    cases = [json.loads(line) for line in CASES.read_text("utf-8").splitlines()]
    assert len({c["id"] for c in cases}) == len(cases) == 21


def test_a_good_answer_passes() -> None:
    case = {"has": ["1,500", "can't|cannot"], "looks": ["expenses"]}
    assert mark(case, {"text": "₹1500. I cannot do more.", "lookedAt": ["expenses"]}) == []


def test_a_wrong_answer_does_not() -> None:
    assert mark({"has": ["1,500"], "looks": ["plan"]}, {"text": "₹1,400"}) == [
        "does not say 1,500",
        "did not look at plan",
    ]


def test_saving_or_drafting_unasked_always_fails() -> None:
    assert mark({}, {"text": "Done."}, saved=4) == ["something was SAVED"]
    assert mark({}, {"text": "A draft.", "draft": {"request": {}}}) == ["made a draft"]


def test_a_draft_is_compared_field_by_field() -> None:
    request = {
        "paidBy": "m0",
        "amount": {"amountMinor": 45000},
        "category": "other",
        "date": "2027-06-02",
    }
    draft = {"request": request, "sharesMinor": {"m0": 22500, "m1": 22500}}
    want = {"by": "Utkarsh", "minor": 45000, "for": ["Pranay", "Utkarsh"], "category": "food"}
    assert mark({"draft": want}, {"text": "", "draft": draft}) == ["draft category is other, not food"]
    assert mark({"draft": want}, {"text": ""}) == ["made no draft"]
