"""What can go wrong in a service. The API turns each one into an HTTP answer."""

from pydantic import BaseModel


class TripNotFound(Exception):
    def __init__(self, trip_id: str) -> None:
        super().__init__(f"There is no trip with id {trip_id}")


class IdempotencyKeyReused(Exception):
    def __init__(self) -> None:
        super().__init__(
            "This Idempotency-Key was already used for a different request. Send a new key for a new request."
        )


class NotSignedIn(Exception):
    def __init__(self) -> None:
        super().__init__("Please sign in first.")


class NotAllowed(Exception):
    """The person is in the trip, but this is for an admin, or for whoever made it (ADR-0020)."""


class TooManyScreens(Exception):
    def __init__(self) -> None:
        super().__init__("This trip is open on too many screens. Close one, and the others keep working.")


class TripIsBusy(Exception):
    def __init__(self) -> None:
        super().__init__("Several people are changing this trip at once. Please try again.")


class JoinLinkNotValid(Exception):
    """Wrong, too old, stopped or replaced. The answer is the same, so a guess learns nothing."""

    def __init__(self) -> None:
        super().__init__("This invite no longer works. Ask an admin of the trip for a new one.")


class AgreementChanged(Exception):
    def __init__(self) -> None:
        super().__init__("Someone changed the money agreement while you read it. Please read it again.")


class ItemNotFound(Exception):
    def __init__(self) -> None:
        super().__init__("That is not in this trip.")


class ItemChanged(Exception):
    """Someone else changed or deleted it first (ADR-0025). ``current`` is how it looks now,
    so the person can choose between theirs and the other one."""

    def __init__(self, current: BaseModel, *, deleted: bool) -> None:
        what = "deleted" if deleted else "changed"
        super().__init__(f"Someone else {what} this first. Look at theirs, then choose.")
        self.current = current
