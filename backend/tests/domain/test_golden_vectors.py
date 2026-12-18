"""Runs the Python engine against the shared answer key in ``test-vectors/``.

The web app's tests read the very same files, so the phone and the server
can never disagree by a paisa without a build going red.
"""

import json
from pathlib import Path
from typing import Any

import pytest

from caravan.domain.ledger import Transfer, settle_up
from caravan.domain.money import FxRate, Money
from caravan.domain.split import allocate

VECTORS = Path(__file__).resolve().parents[3] / "test-vectors"


def cases(file_name: str) -> list[Any]:
    data = json.loads((VECTORS / file_name).read_text(encoding="utf-8"))
    return [pytest.param(case, id=case["name"]) for case in data["cases"]]


@pytest.mark.parametrize("case", cases("allocation.json"))
def test_allocates_exactly_as_the_answer_key_says(case: dict[str, Any]) -> None:
    result = allocate(case["totalMinor"], case["weights"])

    assert result == case["expectedShares"]


@pytest.mark.parametrize("case", cases("settle-up.json"))
def test_settles_up_exactly_as_the_answer_key_says(case: dict[str, Any]) -> None:
    net = {member_id: Money(minor, "INR") for member_id, minor in case["net"].items()}
    expected = [
        Transfer(t["from"], t["to"], Money(t["amountMinor"], "INR")) for t in case["expectedTransfers"]
    ]

    assert settle_up(net) == expected


@pytest.mark.parametrize("case", cases("fx-conversion.json"))
def test_converts_exactly_as_the_answer_key_says(case: dict[str, Any]) -> None:
    rate = FxRate.of(case["from"], case["to"], case["rate"])

    assert rate.convert(Money(case["amountMinor"], case["from"])) == Money(case["expectedMinor"], case["to"])
