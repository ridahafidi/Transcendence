FROM ghcr.io/astral-sh/uv:python3.12-trixie-slim

ENV UV_LINK_MODE=copy

ENV PATH="/opt/venv/bin:$PATH"

ENV UV_PROJECT_ENVIRONMENT=/opt/venv

ENV WATCHFILES_FORCE_POLLING=true

WORKDIR /app

COPY pyproject.toml ./

RUN uv sync --no-install-project

COPY . .

RUN uv sync --locked

ENTRYPOINT [ "fastapi", "dev", "--host", "0.0.0.0" ]
