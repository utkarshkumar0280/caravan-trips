"""The words and small rules of a trip that are not about money sums. No I/O.

A solo trip is a group of one (ADR-0021): the same trip, with ``kind`` set to
``solo``. When a friend joins, only ``kind`` changes.
"""

import datetime as dt
import secrets
from dataclasses import dataclass
from datetime import timedelta
from typing import Literal

from caravan.domain.errors import DomainError

type TripKind = Literal["solo", "group"]

type AgreedSplit = Literal["shared-equal", "all-equal"]
"""How the crew agreed to share costs: extras paid by yourself, or everything shared."""

type DropoutRule = Literal["they-pay", "group-covers", "only-if-replaced"]
"""What happens to the share of someone who leaves after the opt-out date."""

type Pace = Literal["slow", "balanced", "packed"]
type Sleep = Literal["dorm", "private", "hotel"]
type Company = Literal["meet", "alone"]
type CheckInWhen = Literal["morning", "night"]

JOIN_LINK_LIFETIME = timedelta(days=14)
"""Long enough for the friend who never answers, short enough that a forgotten link dies."""


def new_join_code() -> str:
    """144 random bits as 24 letters. Nobody can guess one, so knowing it is the invitation."""
    return secrets.token_urlsafe(18)


@dataclass(frozen=True, slots=True)
class AgreementTerms:
    """What the crew agrees about money before anyone books. Amounts are in minor units."""

    split_rule: AgreedSplit
    dropout_rule: DropoutRule
    per_person_estimate: int | None = None
    deposit: int | None = None
    deposit_due: dt.date | None = None
    opt_out_date: dt.date | None = None

    def check(self, trip_ends: dt.date) -> None:
        for amount in (self.per_person_estimate, self.deposit):
            if amount is not None and amount <= 0:
                raise DomainError("An amount in the money agreement must be more than zero.")
        if self.deposit_due is not None and self.deposit is None:
            raise DomainError("Say how much the deposit is, or leave out its date.")
        for day, what in ((self.deposit_due, "deposit"), (self.opt_out_date, "opt-out")):
            if day is not None and day > trip_ends:
                raise DomainError(f"The {what} date comes after the trip ends.")
