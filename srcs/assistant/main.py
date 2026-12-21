from contextlib import asynccontextmanager
import json, threading, logging

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import StreamingResponse

from src import agent, config, worker
from src.models import ChatRequest, Context
from src.rate_limit import RateLimiter


logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    threading.Thread(target=worker.run, daemon=True, name="rag-worker").start()
    yield


app = FastAPI(lifespan=lifespan)
limiter = RateLimiter(config.RATE_LIMIT_REQUESTS, config.RATE_LIMIT_WINDOW)


@app.get("/live")
def live() -> dict:
    return {"service": "AI Assistant", "status": "OK"}


@app.get("/live")
def live() -> dict:
    return {"service": "AI Assistant", "status": "OK"}


@app.get("/health")
def health() -> dict:
    try:
        config.client.models.get(model=config.GENERATION_MODEL)
        config.client.models.get(model=config.EMBEDDING_MODEL)
    except Exception as error:
        logger.warning("Gemini API health check failed: %s", type(error).__name__)
        raise HTTPException(status_code=503, detail="Gemini API is unavailable") from error

    return {"service": "AI Assistant", "status": "OK", "gemini": "OK"}


@app.post("/chat")
def chat(req: ChatRequest, request: Request) -> StreamingResponse:
    retry_after = limiter.check(req.user_id)
    if retry_after:
        raise HTTPException(
            status_code=429,
            detail="Too many requests",
            headers={"Retry-After": str(retry_after)},
        )

    ctx = Context(
        user_id=req.user_id,
        workspace_id=req.workspace_id,
        cookie_header=request.headers.get("cookie"),
    )

    # One JSON object per line. The status is already 200 once streaming starts,
    # so later failures are reported as an "error" line.
    def events():
        try:
            for event in agent.run(ctx, req.message):
                yield json.dumps(event) + "\n"
        except Exception:
            logger.exception("Assistant request failed")
            yield json.dumps({"type": "error"}) + "\n"

    return StreamingResponse(events(), media_type="application/x-ndjson")
