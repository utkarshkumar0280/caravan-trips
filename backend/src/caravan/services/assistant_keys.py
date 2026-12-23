"""Making, using and switching off the keys of outside assistants (ADR-0014)."""

import datetime as dt
import math
import uuid

from caravan.domain.auth import fingerprint_of, new_secret
from caravan.persistence.accounts import Account, AccountRepository, ThrottleRepository
from caravan.persistence.keys import AssistantKey, AssistantKeyRepository

KEY_LIFETIME = dt.timedelta(days=90)
MOST_KEYS = 5
PREFIX = "caravan_"
"""So that a person, or a tool that looks for leaked keys, can see what this is."""

CALLS = 300
CALLS_WINDOW = dt.timedelta(hours=1)


class TooManyKeys(Exception):
    def __init__(self) -> None:
        super().__init__(f"You have {MOST_KEYS} keys already. Switch one off first.")


class TooManyCalls(Exception):
    def __init__(self, ends_in: dt.timedelta) -> None:
        self.retry_after_seconds = max(1, math.ceil(ends_in.total_seconds()))
        super().__init__("This key was used very often in the last hour. Try again later.")


class AssistantKeyService:
    def __init__(
        self, keys: AssistantKeyRepository, accounts: AccountRepository, throttles: ThrottleRepository
    ) -> None:
        self._keys = keys
        self._accounts = accounts
        self._throttles = throttles

    async def make(self, account: Account, name: str) -> tuple[AssistantKey, str]:
        """The secret is returned once. After that nobody can read it again, not even we."""
        now = dt.datetime.now(dt.UTC)
        if len(await self._keys.of_account(account.id, now)) >= MOST_KEYS:
            raise TooManyKeys
        secret = PREFIX + new_secret()
        key = AssistantKey(str(uuid.uuid4()), account.id, name.strip(), now, now + KEY_LIFETIME)
        await self._keys.insert(fingerprint_of(secret), key)
        return key, secret

    async def mine(self, account: Account) -> list[AssistantKey]:
        return await self._keys.of_account(account.id, dt.datetime.now(dt.UTC))

    async def switch_off(self, account: Account, key_id: str) -> None:
        await self._keys.delete(account.id, key_id)

    async def account_for(self, secret: str) -> Account | None:
        if not secret.startswith(PREFIX):
            return None
        now = dt.datetime.now(dt.UTC)
        key = await self._keys.use(fingerprint_of(secret), now)
        if key is None:
            return None
        count, ends = await self._throttles.count(f"assistant:{key.id}", now, CALLS_WINDOW)
        if count > CALLS:
            raise TooManyCalls(ends - now)
        return await self._accounts.find(key.account_id)
