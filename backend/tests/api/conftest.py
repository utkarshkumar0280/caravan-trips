"""The real app against a real MongoDB, started in Docker by Testcontainers.

Set ``MONGODB_URI_FOR_TESTS`` to point at a MongoDB you already run instead.
"""

import os
import re
import time
from collections.abc import Callable, Iterator
from typing import Any

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pymongo import MongoClient
from pymongo.database import Database

from caravan.api.app import create_app
from caravan.api.settings import Settings

IN_TRIPS = ("expenses", "settlements", "plans", "bookings", "checklist", "comments", "checkIns")


@pytest.fixture(scope="session")
def mongodb_uri() -> Iterator[str]:
    existing = os.environ.get("MONGODB_URI_FOR_TESTS")
    if existing:
        yield existing
        return
    from testcontainers.core.container import DockerContainer

    # A replica set of one, like in Docker Compose. Change streams need it (ADR-0011).
    # The test database is ours alone; the container is thrown away afterwards.
    mongo = DockerContainer("mongo:8.0").with_exposed_ports(27017).with_command("--replSet rs0 --bind_ip_all")
    with mongo:
        host = f"{mongo.get_container_host_ip()}:{mongo.get_exposed_port(27017)}"
        uri = f"mongodb://{host}/caravan_test?directConnection=true"
        _start_replica_set(uri)
        yield uri


def _start_replica_set(uri: str) -> None:
    with MongoClient[dict[str, Any]](uri, serverSelectionTimeoutMS=60_000) as client:
        members = [{"_id": 0, "host": "localhost:27017"}]
        client.admin.command("replSetInitiate", {"_id": "rs0", "members": members})
        for _ in range(300):
            if client.admin.command("hello")["isWritablePrimary"]:
                return
            time.sleep(0.1)
    raise RuntimeError("The test database did not become a replica set")


@pytest.fixture(scope="session")
def db(mongodb_uri: str) -> Iterator[Database[dict[str, Any]]]:
    client: MongoClient[dict[str, Any]] = MongoClient(mongodb_uri, tz_aware=True)
    yield client.get_default_database()
    client.close()


class Inbox:
    """Stands in for the mail server and keeps every email, so a test can open the link."""

    def __init__(self) -> None:
        self.emails: list[tuple[str, str, str]] = []

    async def send(self, to: str, subject: str, body: str) -> None:
        self.emails.append((to, subject, body))

    def last_token(self) -> str:
        found = re.search(r"/auth/callback\?token=(\S+)", self.emails[-1][2])
        assert found is not None
        return found.group(1)


@pytest.fixture
def inbox() -> Inbox:
    return Inbox()


@pytest.fixture
def app(mongodb_uri: str, db: Database[dict[str, Any]], inbox: Inbox) -> FastAPI:
    for name in (
        "expenses",
        "settlements",
        "plans",
        "bookings",
        "checklist",
        "comments",
        "checkIns",
        "jobs",
        "accounts",
        "signInLinks",
        "sessions",
        "throttles",
    ):
        db[name].delete_many({})
    db["trips"].delete_many({"_id": {"$ne": "himalayan-2026"}})
    # The clock stands still. A test that needs it calls run_once itself.
    settings = Settings(mongodb_uri=mongodb_uri, caravan_demo_enabled=True, caravan_clock_seconds=0)
    return create_app(settings, mail=inbox)


@pytest.fixture
def client(app: FastAPI) -> Iterator[TestClient]:
    with TestClient(app) as test_client:  # "with" runs start-up: indexes and the demo trip
        yield test_client


class Person:
    """Someone signed in. Several people can use the same running app in one test."""

    def __init__(self, client: TestClient, inbox: Inbox, name: str) -> None:
        self._client = client
        client.post("/api/auth/links", json={"email": f"{name.lower()}@example.com", "name": name})
        signed_in = client.post("/api/auth/session", json={"token": inbox.last_token()})
        self.account_id: str = signed_in.json()["account"]["id"]
        self._cookie = f"caravan_session={client.cookies['caravan_session']}"
        client.cookies.clear()

    def ask(self, method: str, path: str, **more: Any) -> httpx.Response:
        headers = {"Cookie": self._cookie, **more.pop("headers", {})}
        return self._client.request(method, path, headers=headers, **more)


type SignIn = Callable[[str], Person]


@pytest.fixture
def sign_in(client: TestClient, inbox: Inbox) -> SignIn:
    return lambda name: Person(client, inbox, name)
