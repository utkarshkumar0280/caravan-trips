"""Names and amounts, from our side to words and back."""

import datetime as dt
from decimal import Decimal

import pytest

from caravan.ai.words import amounts_in, claims, found_nothing, numbers_in, read_money, say_money, who
from caravan.domain.errors import DomainError
from caravan.persistence.documents import MemberDocument, TripDocument


@pytest.mark.parametrize(
    ("minor", "currency", "words"),
    [
        (120000, "INR", "₹1,200"),
        (4550, "INR", "₹45.50"),
        (12000000, "INR", "₹1,20,000"),
        (1234567800, "INR", "₹1,23,45,678"),
        (-9900, "INR", "-₹99"),
        (12000000, "USD", "$120,000"),
        (1500, "JPY", "¥1,500"),
        (150000, "NPR", "NPR 1,500"),
    ],
)
def test_say_money(minor: int, currency: str, words: str) -> None:
    assert say_money(minor, currency) == words


@pytest.mark.parametrize(
    ("words", "minor"),
    [
        ("1,200", 120000),
        ("₹1200", 120000),
        ("Rs. 450.50", 45050),
        ("rs 99/-", 9900),
        ("Rs.500 only", 50000),
        ("2 thousand rupees", 200000),
        ("500 rupees", 50000),
        ("INR 75", 7500),
        ("2.5k", 250000),
        ("1.2 lakh", 12000000),
        ("1,20,000", 12000000),
    ],
)
def test_read_money(words: str, minor: int) -> None:
    assert read_money(words, "INR").minor_units == minor


@pytest.mark.parametrize(
    "words", ["", "some", "0", "200 or 300", "12.345", "-50", "$20", "20 dollars", "20 euros"]
)
def test_what_is_not_one_amount(words: str) -> None:
    with pytest.raises(DomainError):
        read_money(words, "INR")


def test_amounts_in_a_sentence() -> None:
    text = "Ankit pays ₹1,20,000 and Rs. 450.50, then 99 rupees. On 3 June at 06:30, 4 people, ₹500.00."
    assert amounts_in(text) == {"120000", "450.50", "99", "500"}


@pytest.mark.parametrize(
    ("text", "drafted", "claimed"),
    [
        ("The jeep is not booked. I will draft an expense of 99,999.", False, True),
        ("I've added the dinner.", True, True),
        ("I have saved it for you.", True, True),
        ("I drafted it. Press Add it.", True, False),
        ("I drafted it. Press Add it.", False, True),
        ("I can't delete things. You can do that on the Expenses page.", False, False),
        ("I couldn't find that in your trip.", False, False),
        ("You paid for the dinner, and Ankit booked the bus.", False, False),
        ("Pranay ko ₹1,500 dena hai.", False, False),
    ],
)
def test_it_may_not_claim_what_it_did_not_do(text: str, drafted: bool, claimed: bool) -> None:
    assert claims(text, drafted=drafted) is claimed


def test_it_says_that_it_found_nothing() -> None:
    assert found_nothing("I couldn\u2019t find that in your trip.")
    assert found_nothing("There was no mention of driving at night.")
    assert found_nothing("The password is not recorded.")
    assert not found_nothing("The jeep is not booked. I can't delete things.")


def test_numbers_somebody_typed() -> None:
    assert numbers_in("maine 2.5k diye, 1,20,000 nahi. 3 log, 45.50") == {
        Decimal(2500), Decimal(120000), Decimal(3), Decimal("45.50"),
    }  # fmt: skip


def _trip(*names: str) -> TripDocument:
    members = tuple(MemberDocument(id=f"m{i}", name=name) for i, name in enumerate(names))
    day = dt.date(2027, 6, 1)
    return TripDocument("spiti", "Spiti", "INR", day, day, members, created_by="m0")


def test_who_is_meant() -> None:
    trip = _trip("Utkarsh", "Ankit Rao", "Ankit Shah", "Pranay")
    assert who(trip, "me", "m0").id == "m0"
    assert who(trip, "Maine", "m3").id == "m3"
    assert who(trip, " pranay ", "m0").id == "m3"
    assert who(trip, "ankit shah", "m0").id == "m2"
    with pytest.raises(DomainError, match="Ankit Rao or Ankit Shah"):
        who(trip, "Ankit", "m0")
    with pytest.raises(DomainError, match="Nobody on this trip is called Rahul"):
        who(trip, "Rahul", "m0")
