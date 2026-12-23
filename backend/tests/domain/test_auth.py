import pytest

from caravan.domain.auth import display_name, fingerprint_of, mask_email, new_secret, normalise_email
from caravan.domain.errors import DomainError


def test_the_same_person_however_they_type_it() -> None:
    assert normalise_email("  Utkarsh@Gmail.COM ") == "utkarsh@gmail.com"


@pytest.mark.parametrize(
    "typo",
    [
        "",
        "utkarsh",
        "utkarsh@gmail",
        "utkarsh@@gmail.com",
        "utkarsh@gmail.com.",
        "a b@gmail.com",
        "a@gmail.com,b@gmail.com",  # two people
        "a@gmail.com\nBcc: b@gmail.com",  # tries to add a header to our email
        "<a@gmail.com>",
        "a" * 250 + "@gmail.com",
    ],
)
def test_refuses_what_is_not_one_email_address(typo: str) -> None:
    with pytest.raises(DomainError, match="does not look like an email"):
        normalise_email(typo)


def test_masks_the_address_on_screen() -> None:
    assert mask_email("nobody@gmail.com") == "n•••@gmail.com"


def test_uses_the_start_of_the_email_when_no_name_was_given() -> None:
    assert display_name("  Utkarsh   Kumar ", "u@gmail.com") == "Utkarsh Kumar"
    assert display_name(None, "utkarsh@gmail.com") == "utkarsh"
    assert display_name("   ", "utkarsh@gmail.com") == "utkarsh"


def test_secrets_are_long_different_and_stored_only_as_a_fingerprint() -> None:
    one, two = new_secret(), new_secret()
    assert one != two
    assert len(one) >= 43
    assert one not in fingerprint_of(one)
    assert fingerprint_of(one) == fingerprint_of(one)
