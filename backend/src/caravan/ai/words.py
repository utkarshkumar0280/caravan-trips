"""Turning exact data into short sentences for the model, and its words back into exact data.

A small model is bad at sums and at long ids, and good at reading. So it gets names
and finished amounts ("₹1,200"), and gives names and words back. The maths and
the ids stay on our side.
"""

import re
from decimal import Decimal

from caravan.domain.errors import DomainError
from caravan.domain.money import Money, exponent_of
from caravan.persistence.documents import MemberDocument, TripDocument

_SIGNS = {"INR": "₹", "USD": "$", "EUR": "€", "GBP": "£", "THB": "฿", "JPY": "¥"}
_CALLED = {"INR": {"rs", "re", "rupee", "rupees", "rupaye", "rupay", "bucks"}}
_TIMES = {"k": 1_000, "thousand": 1_000, "lakh": 100_000, "lac": 100_000}
_NUMBER = r"\d[\d,]*(?:\.\d+)?"
_ME = {"i", "me", "my", "myself", "you", "main", "maine", "mujhe"}
"""How people say "me", in English and in Hinglish."""


_EVERYBODY = {"everyone", "everybody", "all", "all of us", "us", "sab", "sabke", "sabhi"}


def say_money(minor: int, currency: str) -> str:
    """``120000`` paise is "₹1,200", and ``4550`` is "₹45.50". India writes 1,20,000."""
    digits = exponent_of(currency)
    whole, part = divmod(abs(minor), 10**digits)
    grouped = _indian(whole) if currency == "INR" else f"{whole:,}"
    cents = f".{part:0{digits}d}" if part else ""
    sign = _SIGNS.get(currency)
    return f"{'-' if minor < 0 else ''}{sign or currency + ' '}{grouped}{cents}"


def _indian(whole: int) -> str:
    text = str(whole)
    head, tail = text[:-3], text[-3:]
    return f"{re.sub(r'(?<=\d)(?=(\d\d)+$)', ',', head)},{tail}" if head else tail


def read_money(words: str, currency: str) -> Money:
    """The amount as somebody said it: "1,200", "₹1200", "Rs. 450.50" or "2.5k".

    "$20" on a trip in rupees is refused. Twenty rupees would be wrong, and we have no rate.
    """
    match = re.fullmatch(
        rf"(?P<before>[^\d-]*)(?P<number>{_NUMBER})\s*(?P<times>k|thousand|lakh|lac)?\b(?P<after>\D*)",
        words.strip().lower(),
    )
    if match is None:
        raise DomainError(f'"{words}" is not one amount')
    said = {match["before"].strip(" ."), match["after"].strip(" ./-")} - {"", "only"}
    if said - {currency.lower(), _SIGNS.get(currency), *_CALLED.get(currency, ())}:
        raise DomainError(f'"{words}" is not in {currency}. Ask how much it was in {currency}')
    times = _TIMES.get(match["times"], 1)
    money = Money.parse(match["number"].replace(",", ""), currency)
    if money.minor_units <= 0:
        raise DomainError("The amount must be more than zero")
    return Money(money.minor_units * times, currency)


def numbers_in(text: str) -> set[Decimal]:
    """Every number somebody typed, with or without a currency: "2.5k" is 2500."""
    found = re.findall(rf"({_NUMBER})\s*(k|thousand|lakh|lac)?\b", text.lower())
    return {Decimal(number.replace(",", "")) * _TIMES.get(times, 1) for number, times in found}


def who(trip: TripDocument, name: str, me: str) -> MemberDocument:
    """The person meant by "Ankit", "ankit rao" or "me". Two Ankits is a question, not a guess."""
    said = name.strip().lower()
    here = [m for m in trip.members if not m.removed]
    if said in _ME:
        return next(m for m in here if m.id == me)
    exact = [m for m in here if m.name.lower() == said]
    first = [m for m in here if m.name.lower().split()[0] == said]
    match exact or first:
        case [one]:
            return one
        case []:
            raise DomainError(f"Nobody on this trip is called {name}. The people are: {names(trip)}")
        case several:
            raise DomainError(f"{name} can be {' or '.join(m.name for m in several)}. Ask which one")


def means_everybody(name: str) -> bool:
    return name.strip().lower() in _EVERYBODY


def names(trip: TripDocument) -> str:
    return ", ".join(m.name for m in trip.members if not m.removed)


_FIGURE = re.compile(rf"(?:₹|rs\.?|inr|[$€£¥฿])\s*({_NUMBER})|({_NUMBER})\s*(?:₹|rs\b|rupees?)", re.I)


_I_DID = r"\bI(?:'ve| have|'ll| will| am going to)?(?: now| just| also)? "
_SAVING = r"(?:add|save|delete|remove|change|book|pay|send|cancel)(?:e?d)?\b|\bpaid\b|\bsent\b"
_DRAFTING = r"(?:draft|create|make)(?:e?d)?\b|\bmade\b"


def claims(text: str, *, drafted: bool) -> bool:
    """Does it say that it did something it cannot do, or made a draft that is not there?"""
    text = text.replace("\u2019", "'")
    deeds = _SAVING if drafted else f"{_SAVING}|{_DRAFTING}"
    return re.search(f"{_I_DID}(?:{deeds})", text, re.I) is not None


_NOTHING = re.compile(
    r"(?:couldn't|could not|didn't|did not|can't|cannot) (?:find|see)|\bno (?:mention|record|note)"
    r"|no information|not (?:mentioned|recorded|provided|specified|available)|don't have|nahi mil",
    re.I,
)


def found_nothing(text: str) -> bool:
    return _NOTHING.search(text.replace("\u2019", "'")) is not None


def amounts_in(text: str) -> set[str]:
    """Every amount of money in a text, without commas, so that 1,20,000 equals 120,000."""
    found = (a or b for a, b in _FIGURE.findall(text))
    return {n.replace(",", "").removesuffix(".00").rstrip(".") for n in found}
