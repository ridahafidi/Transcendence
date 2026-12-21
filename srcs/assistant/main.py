from contextlib import asynccontextmanager
import threading, logging

from fastapi import FastAPI, HTTPException, Request

from src import agent, config, worker
from src.models import ChatRequest, Context


logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    threading.Thread(target=worker.run, daemon=True, name="rag-worker").start()
    yield


app = FastAPI(lifespan=lifespan)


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
def chat(req: ChatRequest, request: Request) -> dict:
    try:
        reply, used = agent.run(
            Context(user_id=req.user_id,
                    workspace_id=req.workspace_id,
                    cookie_header=request.headers.get("cookie")
            ),
            req.message
        )
    except Exception as e:
        logger.exception("Assistant request failed")
        raise HTTPException(
        status_code=502, detail="Assistant could not process the request"
        ) from e

    

    return {"reply": reply, "tools_used": used}
