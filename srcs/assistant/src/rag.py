from google.genai import types

from .models import Context
from .config import client
from . import config

import psycopg, logging



logger = logging.getLogger(__name__)


def doc_text(content: str, title: str) -> str:
    return f"title: {title} | text: {content}"


def chunk_text(text: str, size: int = 1000, overlap: int = 150) -> list[str]:
    chunks: list[str] = []
    current = ""
    for paragraph in (p.strip() for p in text.split("\n\n")):
        if not paragraph:
            continue
        if current and len(current) + len(paragraph) + 2 > size:
            chunks.append(current)
            current = f"{current[-overlap:]}\n\n{paragraph}"
        else:
            current = f"{current}\n\n{paragraph}" if current else paragraph
        while len(current) > size * 2:
            chunks.append(current[:size])
            current = current[size - overlap:]
    if current:
        chunks.append(current)
    return chunks


def query_text(question: str) -> str:
    return f"task: question answering | query: {question}"


def embed(texts: list[str]) -> list[list[float]]:
    contents = [types.Content(parts=[types.Part.from_text(text=t)]) for t in texts]
    try:
        result = client.models.embed_content(
            model=config.EMBEDDING_MODEL,
            contents=contents,
            config=types.EmbedContentConfig(output_dimensionality=config.EMBED_DIM),
        )
    except Exception:
        logger.exception("Embedding request failed")
        raise
    if result.embeddings is None:
        raise RuntimeError("Embedding service returned no embeddings")
    vectors = []
    for embedding in result.embeddings:
        if embedding.values is None:
            raise RuntimeError("Embedding service returned an empty vector")
        vectors.append(list(embedding.values))
    return vectors


def vec(values: list[float]) -> str:
    return "[" + ",".join(f"{x:.6f}" for x in values) + "]"


def retrieve(ctx: Context, question: str, k: int = 5) -> list[dict[str, str]]:
    query_vector = vec(embed([query_text(question)])[0])
    try:
        with psycopg.connect(config.DATABASE_URL) as conn:
            rows = conn.execute(
                "SELECT c.source, c.content FROM rag.chunks c "
                "JOIN workspace_members wm ON wm.workspace_id = c.workspace_id "
                "WHERE c.workspace_id = %s AND wm.user_id = %s "
                "ORDER BY c.embedding <=> %s::vector LIMIT %s",
                (ctx.workspace_id, ctx.user_id, query_vector, k),
            ).fetchall()
    except Exception:
        logger.exception("RAG retrieval failed for workspace %s", ctx.workspace_id)
        raise
    logger.info(
        "Retrieved %d RAG chunk(s) for workspace %s",
        len(rows),
        ctx.workspace_id,
    )
    return [{"source": source, "text": content} for source, content in rows]
