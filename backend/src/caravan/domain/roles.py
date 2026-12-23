"""Who can do what in a trip's crew (ADR-0020). It works like a WhatsApp group.

A line for line partner of the web app's ``src/lib/roles.ts``. Both sides run
the examples in ``test-vectors/roles.json``, so they can never disagree. The
web app uses these rules to hide buttons; the server uses them to say no.
"""

from collections.abc import Collection, Mapping
from typing import Literal

type Role = Literal["admin", "crew"]
type Roles = Mapping[str, Role]
"""Member id to role. Anyone missing counts as crew."""


def is_admin(roles: Roles, member_id: str | None) -> bool:
    return member_id is not None and roles.get(member_id) == "admin"


def admin_count(roles: Roles) -> int:
    return sum(role == "admin" for role in roles.values())


def can_add_members(roles: Roles, actor: str | None) -> bool:
    """Only an admin may add people."""
    return is_admin(roles, actor)


def can_make_admin(roles: Roles, actor: str | None, target: str) -> bool:
    """Only an admin may promote, and only someone who is crew today."""
    return is_admin(roles, actor) and actor != target and not is_admin(roles, target)


def can_remove_admin(roles: Roles, actor: str | None, target: str) -> bool:
    """An admin may take admin away from anyone, themselves included, while another admin is left."""
    return is_admin(roles, actor) and is_admin(roles, target) and admin_count(roles) > 1


def can_remove_member(roles: Roles, removed: Collection[str], actor: str | None, target: str) -> bool:
    """An admin may remove anyone else who is still in the trip, another admin included."""
    return is_admin(roles, actor) and actor != target and target not in removed


def can_change_expense(roles: Roles, actor: str | None, added_by: str | None) -> bool:
    """Only whoever added a shared expense, or an admin, may change or delete it."""
    return actor is not None and (actor == added_by or is_admin(roles, actor))


def can_add_back(roles: Roles, removed: Collection[str], actor: str | None, target: str) -> bool:
    """Only an admin may bring a removed person back."""
    return is_admin(roles, actor) and target in removed
