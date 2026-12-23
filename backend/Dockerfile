# Builds the API into a small image (ADR-0018).
# Stage 1 installs the locked dependencies with uv; stage 2 copies only the
# ready virtual environment and the code, and runs as a non-root user.
FROM python:3.13-slim AS build
COPY --from=ghcr.io/astral-sh/uv:0.11 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /app
# Dependencies first, so editing the code does not reinstall them.
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY README.md ./
COPY src ./src
RUN uv sync --locked --no-dev --no-editable

FROM python:3.13-slim
RUN useradd --system --uid 10001 caravan
WORKDIR /app
COPY --from=build /app/.venv /app/.venv
ENV PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1
USER caravan
EXPOSE 8080
# Our own log has one line for each request, without addresses of people or things (ADR-0015).
# People keep a line open for live updates (ADR-0011). Without a limit, stopping would wait for them.
CMD ["uvicorn", "caravan.api.app:create_app", "--factory", "--host", "0.0.0.0", "--port", "8080", "--timeout-graceful-shutdown", "5", "--no-access-log"]
