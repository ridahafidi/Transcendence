FROM ghcr.io/astral-sh/uv:python3.12-trixie-slim

ENV UV_LINK_MODE=copy \
    UV_PROJECT_ENVIRONMENT=/opt/venv \
    PATH="/opt/venv/bin:$PATH" \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY assistant/pyproject.toml assistant/uv.lock ./

RUN uv sync --locked --no-install-project

COPY assistant/ .

EXPOSE 8000

CMD ["fastapi", "run", "main.py", "--host", "0.0.0.0", "--port", "8000"]
