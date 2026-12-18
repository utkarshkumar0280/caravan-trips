"""Who owes whom. Every amount must already be in the trip's home currency."""

from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field

from caravan.domain.money import Money
from caravan.domain.ordering import sorted_by_id, utf16_key


@dataclass(frozen=True, slots=True)
class Charge:
    """One paid expense as the ledger sees it: who paid, and each person's share."""

    paid_by: str
    amount: Money
    shares: Mapping[str, Money] = field(hash=False)


@dataclass(frozen=True, slots=True)
class Payment:
    """Money one member has already sent another to settle up."""

    sender: str
    receiver: str
    amount: Money


@dataclass(frozen=True, slots=True)
class Transfer:
    """A payment someone should make to settle the group."""

    sender: str
    receiver: str
    amount: Money


def net_balances(
    currency: str,
    member_ids: Iterable[str],
    charges: Iterable[Charge],
    payments: Iterable[Payment] = (),
) -> dict[str, Money]:
    """Net position per member, sorted by id.

    Positive means the group owes them money, negative means they owe the
    group. The values always add up to zero.
    """
    net: dict[str, Money] = {member_id: Money.zero(currency) for member_id in member_ids}

    def add(member_id: str, amount: Money) -> None:
        net[member_id] = net[member_id] + amount if member_id in net else amount

    for charge in charges:
        add(charge.paid_by, charge.amount)
        for member_id, share in charge.shares.items():
            add(member_id, -share)
    for payment in payments:
        add(payment.sender, payment.amount)
        add(payment.receiver, -payment.amount)
    return sorted_by_id(net)


@dataclass(slots=True)
class _Position:
    """A running balance, used only inside ``settle_up``."""

    member_id: str
    amount: int


def _largest_first(positions: list[_Position]) -> list[_Position]:
    by_id = sorted(positions, key=lambda p: utf16_key(p.member_id))
    return sorted(by_id, key=lambda p: p.amount, reverse=True)  # sort is stable, so id order holds on ties


def settle_up(net: Mapping[str, Money]) -> list[Transfer]:
    """The transfers that settle everyone.

    Greedy: the biggest debtor pays the biggest creditor, again and again.
    Ties go to the id that sorts first, so the answer is always the same.
    ``test-vectors/settle-up.json`` holds the shared answer key.
    """
    creditors = _largest_first([_Position(i, b.minor_units) for i, b in net.items() if b.is_positive()])
    debtors = _largest_first([_Position(i, -b.minor_units) for i, b in net.items() if b.is_negative()])

    transfers: list[Transfer] = []
    c = d = 0
    while c < len(creditors) and d < len(debtors):
        creditor, debtor = creditors[c], debtors[d]
        amount = min(creditor.amount, debtor.amount)
        currency = net[creditor.member_id].currency
        transfers.append(Transfer(debtor.member_id, creditor.member_id, Money(amount, currency)))
        creditor.amount -= amount
        debtor.amount -= amount
        if creditor.amount == 0:
            c += 1
        if debtor.amount == 0:
            d += 1
    return transfers
