from caravan.domain.ledger import Charge, Payment, net_balances, settle_up
from caravan.domain.money import Money
from caravan.domain.split import equal, shares

CREW = ["aiiyan", "ankit", "pranay", "utkarsh"]


def test_balances_always_add_up_to_zero() -> None:
    flight = Money(3_340_000, "INR")
    charge = Charge("aiiyan", flight, shares(flight, equal(["utkarsh", "ankit", "aiiyan"])))

    net = net_balances("INR", CREW, [charge])

    assert net["aiiyan"] == Money(2_226_666, "INR")
    assert net["pranay"] == Money.zero("INR")
    assert sum(m.minor_units for m in net.values()) == 0


def test_a_recorded_payment_reduces_what_is_owed() -> None:
    dinner = Money(4_000, "INR")
    charge = Charge("ankit", dinner, shares(dinner, equal(["ankit", "pranay"])))
    paid_back = Payment("pranay", "ankit", Money(2_000, "INR"))

    net = net_balances("INR", CREW, [charge], [paid_back])

    assert settle_up(net) == []
