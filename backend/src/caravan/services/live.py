"""Live updates: a friend changes something, and your screen follows (ADR-0011).

We never send the change itself. We ring a bell: "something about the expenses is
different". The app then asks for the expenses as always, through the same door
with the same rules. So nothing can leak through this second way in, and a bell
that rings twice, or once for three changes, does no harm.
"""

import asyncio
import logging
from collections import defaultdict
from collections.abc import AsyncIterator, Iterator
from contextlib import contextmanager

from caravan.persistence.changes import Change, ChangeFeed
from caravan.services.access import TripAccess
from caravan.services.errors import NotSignedIn, TooManyScreens
from caravan.telemetry import open_lines

log = logging.getLogger(__name__)

MOST_SCREENS = 10
"""Streams one person may have open in one trip. Each costs the free server a little memory."""

EVERYTHING = "everything"
"""We may have missed something, so look at all of it."""


class Listener:
    """One open screen. It remembers which bells rang until someone looks."""

    def __init__(self, member_id: str) -> None:
        self.member_id = member_id
        self._rang: set[str] = set()
        self._bell = asyncio.Event()

    def ring(self, what: str) -> None:
        # A set, not a queue. A slow phone never makes a long line: it hears each kind once.
        self._rang.add(what)
        self._bell.set()

    async def next(self) -> list[str]:
        await self._bell.wait()
        rang, self._rang = self._rang, set()
        self._bell.clear()
        return sorted(rang)


class LiveUpdates:
    def __init__(self, feed: ChangeFeed) -> None:
        self._feed = feed
        self._listeners: dict[str, set[Listener]] = defaultdict(set)

    @contextmanager
    def listen(self, access: TripAccess) -> Iterator[Listener]:
        if access.member_id is None:  # someone looking at the demo
            raise NotSignedIn
        here = self._listeners[access.trip.id]
        if sum(one.member_id == access.member_id for one in here) >= MOST_SCREENS:
            raise TooManyScreens
        listener = Listener(access.member_id)
        here.add(listener)
        open_lines.add(1)
        try:
            yield listener
        finally:
            here.discard(listener)
            open_lines.add(-1)
            if not here:
                self._listeners.pop(access.trip.id, None)

    async def run_forever(self, wait_seconds: float = 5) -> None:
        """Follow MongoDB and ring the bells. A lost connection is picked up again."""
        while True:
            try:
                await self._follow(self._feed.follow())
            except Exception as e:
                log.warning("Live updates stopped (%s). Trying again in %s s.", e, wait_seconds)
            await asyncio.sleep(wait_seconds)

    async def _follow(self, changes: AsyncIterator[Change | None]) -> None:
        async for change in changes:
            if change is None:
                # MongoDB tells us everything from here on. What came before, nobody told us.
                for here in self._listeners.values():
                    for listener in here:
                        listener.ring(EVERYTHING)
                continue
            for listener in self._listeners.get(change.trip_id, ()):
                if change.only_for in (None, listener.member_id):
                    listener.ring(change.collection)
