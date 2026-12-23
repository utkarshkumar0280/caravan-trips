"""Following one request through the whole app, without writing down anything private (ADR-0015).

Three kinds of notes, and one number that ties them together:

* a **trace** is the path of one request: which steps, and how long each took
* a **metric** is a number over time: how many requests, how slow
* a **log** is a sentence about something that happened

Every trace has an id. It is in each log line and in every error a person sees, so
"it said code 4bf92f35" is enough to find what happened.

**The rule for private data: we write down what is on the list, never "everything but".**
A request's note holds the kind of address (``/api/trips/{trip_id}``), never the real
one, and nobody's name, email, link or amount.
"""

import json
import logging
import re
import sys
import time
from collections.abc import Awaitable, Callable, Iterator, MutableMapping
from contextlib import contextmanager
from typing import Any

from opentelemetry import metrics, propagate, trace
from opentelemetry.logs import SeverityNumber
from opentelemetry.sdk.metrics import MeterProvider
from opentelemetry.sdk.metrics.export import PeriodicExportingMetricReader
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.trace import Span, SpanKind, StatusCode
from pymongo import monitoring

log = logging.getLogger("caravan.requests")
_tracer = trace.get_tracer("caravan")
_meter = metrics.get_meter("caravan")

_request_seconds = _meter.create_histogram(
    "http.server.request.duration", unit="s", description="How long people waited for an answer"
)
_database_seconds = _meter.create_histogram(
    "db.client.operation.duration", unit="s", description="How long MongoDB took"
)
emails = _meter.create_counter("caravan.emails", description="Emails sent, tried again and given up on")
open_lines = _meter.create_up_down_counter("caravan.live.lines", description="Screens that listen now")


# ---- Steps ----


@contextmanager
def step(name: str, came_from: str | None = None, **facts: str | int) -> Iterator[Span]:
    """One named step in a trace. ``came_from`` carries on a trace that started elsewhere."""
    context = propagate.extract({"traceparent": came_from}) if came_from else None
    # Exceptions are noted by kind only. Their words may hold an address: MongoDB's
    # "duplicate key" error quotes the email it found twice.
    with _tracer.start_as_current_span(
        name, context, attributes=facts, record_exception=False, set_status_on_exception=False
    ) as span:
        try:
            yield span
        except Exception as e:
            failed(span, e)
            raise


def failed(span: Span, e: BaseException) -> None:
    span.set_attribute("error.type", type(e).__name__)
    span.set_status(StatusCode.ERROR)


def where_we_are() -> str | None:
    """The trace we are in, as one line to keep with a job, so that its email joins the same trace."""
    carrier: dict[str, str] = {}
    propagate.inject(carrier)
    return carrier.get("traceparent")


def trace_id() -> str | None:
    context = trace.get_current_span().get_span_context()
    return f"{context.trace_id:032x}" if context.is_valid else None


# ---- Requests ----

type Message = MutableMapping[str, Any]
type App = Callable[[Message, Callable[[], Awaitable[Message]], Callable[[Message], Awaitable[None]]], Any]


class WatchRequests:
    """Around every request: a trace, a number, and one line in the log."""

    def __init__(self, app: App) -> None:
        self._app = app

    async def __call__(
        self,
        scope: Message,
        receive: Callable[[], Awaitable[Message]],
        send: Callable[[Message], Awaitable[None]],
    ) -> None:
        if scope["type"] != "http" or scope["path"] == "/health":
            await self._app(scope, receive, send)
            return
        headers = dict(scope["headers"])
        came_from = headers.get(b"traceparent", b"").decode("latin-1")
        context = propagate.extract({"traceparent": came_from})
        method: str = scope["method"]
        started, status, endless = time.perf_counter(), 500, False

        async def watched_send(message: Message) -> None:
            nonlocal status, endless
            if message["type"] == "http.response.start":
                status = message["status"]
                endless = (b"content-type", b"text/event-stream; charset=utf-8") in message["headers"]
                message["headers"] = [*message["headers"], (b"x-trace-id", (trace_id() or "").encode())]
            await send(message)

        with _tracer.start_as_current_span(
            method, context, SpanKind.SERVER, record_exception=False, set_status_on_exception=False
        ) as span:
            scope.setdefault("state", {})["trace_id"] = trace_id()
            try:
                await self._app(scope, receive, watched_send)
            except Exception as e:
                failed(span, e)
                log.exception("%s %s broke", method, _kind_of_address(scope))
                raise
            finally:
                seconds = time.perf_counter() - started
                address = _kind_of_address(scope)
                facts: dict[str, str | int] = {
                    "http.request.method": method,
                    "http.route": address,
                    "http.response.status_code": status,
                }
                span.update_name(f"{method} {address}")
                span.set_attributes(facts)
                if status >= 500:
                    span.set_status(StatusCode.ERROR)
                if endless:  # someone looked at a trip for ten minutes; nobody waited for ten minutes
                    log.info("%s %s closed after %.0f s", method, address, seconds)
                else:
                    _request_seconds.record(seconds, facts)
                    log.info("%s %s %s in %.0f ms", method, address, status, seconds * 1000)


def _kind_of_address(scope: Message) -> str:
    """``/api/trips/{trip_id}``. An address nobody made has no kind, and is not repeated here."""
    route = scope.get("route")
    return str(getattr(route, "path", None) or "(no such address)")


# ---- MongoDB ----


class WatchMongo(monitoring.CommandListener):
    """A step for each question to MongoDB. The question itself is never written down."""

    def __init__(self) -> None:
        self._open: dict[int, tuple[Span, dict[str, str | int]]] = {}

    def started(self, event: monitoring.CommandStartedEvent) -> None:
        # Only as part of something. The clock looks every few seconds, and "nothing to do"
        # a thousand times a day would bury the rest.
        if not trace.get_current_span().is_recording():
            return
        named = event.command.get(event.command_name)
        facts: dict[str, str | int] = {
            "db.system.name": "mongodb",
            "db.operation.name": event.command_name,
            "db.collection.name": named if isinstance(named, str) else "",
        }
        name = f"{facts['db.operation.name']} {facts['db.collection.name']}".strip()
        self._open[event.request_id] = _tracer.start_span(name, kind=SpanKind.CLIENT, attributes=facts), facts

    def succeeded(self, event: monitoring.CommandSucceededEvent) -> None:
        self._end(event.request_id, event.duration_micros / 1e6)

    def failed(self, event: monitoring.CommandFailedEvent) -> None:
        code = event.failure.get("codeName") or event.failure.get("code") or "no answer"
        self._end(event.request_id, event.duration_micros / 1e6, str(code))

    def _end(self, request_id: int, seconds: float, error: str | None = None) -> None:
        span, facts = self._open.pop(request_id, (None, {}))
        if span is None:
            return
        if error:
            span.set_attribute("error.type", error)
            span.set_status(StatusCode.ERROR)
        span.end()
        _database_seconds.record(seconds, facts)


# ---- Logs ----

_PRIVATE = (
    # The password first, or "hush@cluster0.mongodb.net" would look like an email.
    (re.compile(r"(?<=://)[^/\s:@]+:[^/\s@]+(?=@)"), "<password>"),
    (re.compile(r"[\w.+%-]+@[\w-]+(?:\.[\w-]+)+"), "<email>"),
    # Links and codes are long, and mix small letters, capitals and digits. An id does not.
    (re.compile(r"(?<![\w-])(?=[\w-]*[a-z])(?=[\w-]*[A-Z])(?=[\w-]*\d)[\w-]{16,}"), "<secret>"),
)


def scrub(text: str) -> str:
    """The safety net. Our own lines never hold such things, but an error from a library may."""
    for pattern, instead in _PRIVATE:
        text = pattern.sub(instead, text)
    return text


class _Lines(logging.Formatter):
    """One line for each log, with the trace it belongs to."""

    def __init__(self, as_json: bool) -> None:
        super().__init__("%(message)s")
        self._as_json = as_json

    def format(self, record: logging.LogRecord) -> str:
        words, at = scrub(super().format(record)), self.formatTime(record)
        if not self._as_json:
            trace_ = f" [{t[:8]}]" if (t := trace_id()) else ""
            return f"{at} {record.levelname:<7}{trace_} {words}"
        line = {"at": at, "level": record.levelname, "from": record.name, "says": words, "trace": trace_id()}
        return json.dumps({k: v for k, v in line.items() if v is not None}, ensure_ascii=False)


class _ToCollector(logging.Handler):
    """The same lines, sent to Grafana, where a click goes from the line to its trace."""

    def __init__(self, provider: Any) -> None:
        super().__init__()
        self._logger = provider.get_logger("caravan")
        self.setFormatter(logging.Formatter("%(message)s"))

    def emit(self, record: logging.LogRecord) -> None:
        self._logger.emit(
            timestamp=int(record.created * 1e9),
            severity_number=SeverityNumber(min(record.levelno // 10 * 4 + 1, 21)),
            severity_text=record.levelname,
            body=scrub(self.format(record)),
            attributes={"logger": record.name},
        )


# ---- Switching it on ----

_on = False


def switch_on(*, collector: str | None, as_json: bool, version: str) -> None:
    """Once for each process. With no collector nothing leaves this computer, and the logs still
    carry their trace ids."""
    global _on
    if _on:
        return
    _on = True
    about = Resource.create({"service.name": "caravan-api", "service.version": version})
    traces = TracerProvider(resource=about)
    trace.set_tracer_provider(traces)

    lines = logging.StreamHandler(sys.stdout)
    lines.setFormatter(_Lines(as_json))
    ours = logging.getLogger("caravan")
    ours.setLevel(logging.INFO)
    ours.addHandler(lines)
    ours.propagate = True  # the tests listen at the top
    # The web server prints every exception once more, words and all. So it goes through our
    # cleaning too.
    server = logging.getLogger("uvicorn")
    server.handlers, server.propagate = [lines], False
    logging.getLogger("uvicorn.error").handlers = []
    logging.getLogger().addHandler(logging.NullHandler())  # so the top does not print them again
    if not collector:
        return

    from opentelemetry.exporter.otlp.proto.http.log_exporter import OTLPLogExporter
    from opentelemetry.exporter.otlp.proto.http.metric_exporter import OTLPMetricExporter
    from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
    from opentelemetry.sdk.logs import LoggerProvider
    from opentelemetry.sdk.logs.export import BatchLogRecordProcessor

    # Each one reads OTEL_EXPORTER_OTLP_ENDPOINT, and _HEADERS for a key, by itself.
    traces.add_span_processor(BatchSpanProcessor(OTLPSpanExporter()))
    numbers = PeriodicExportingMetricReader(OTLPMetricExporter(), export_interval_millis=15_000)
    metrics.set_meter_provider(MeterProvider([numbers], resource=about))
    records = LoggerProvider(resource=about)
    records.add_log_record_processor(BatchLogRecordProcessor(OTLPLogExporter()))
    ours.addHandler(_ToCollector(records))
