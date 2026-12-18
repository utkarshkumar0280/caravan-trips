"""Errors for a broken trip rule. The API turns every ``DomainError`` into a 422."""


class DomainError(Exception):
    """A rule of the domain was broken, for example an exact split that misses the total."""

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message
