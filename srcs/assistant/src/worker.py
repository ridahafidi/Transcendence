from . import config, rag

import psycopg, time, logging

BATCH = 16
MAX_DOCS_PER_CYCLE = 20
WAKE_UP_EVERY = 60

logger = logging.getLogger(__name__)

PENDING_SQL = """
SELECT s.doc_id, s.workspace_id, s.title, s.body, s.update_at
FROM rag.source s
LEFT JOIN (
    SELECT doc_id, max(source_update_at) AS indexed_at FROM rag.chunks GROUP BY doc_id
) c ON c.doc_id = s.doc_id
WHERE length(btrim(s.body)) > 0
    AND (c.doc_id IS NULL OR c.indexed_at < s.update_at)
ORDER BY s.update_at
LIMIT %s
"""

def store(conn, doc_id, workspace_id, title, body, updated_at) -> bool:
    chunks = rag.chunk_text(body)
    if not chunks:
        logger.info("Skipping empty source document %s", doc_id)
        return False

    logger.info("Indexing document %s as %d chunk(s)", doc_id, len(chunks))
    vectors: list[list[float]] = []
    for i in range(0, len(chunks), BATCH):
        vectors += rag.embed([rag.doc_text(c, title) for c in chunks[i:i + BATCH]])

    if len(vectors) != len(chunks):
        raise RuntimeError(
            f"Embedding service returned {len(vectors)} vectors for {len(chunks)} chunks"
        )

    current_source = conn.execute(
        "SELECT 1 FROM rag.source "
        "WHERE doc_id = %s AND length(btrim(body)) > 0 AND update_at = %s "
        "FOR UPDATE",
        (doc_id, updated_at),
    ).fetchone()
    if current_source is None:
        logger.info("Skipping stale source document %s", doc_id)
        return False

    conn.execute("DELETE FROM rag.chunks WHERE doc_id = %s", (doc_id,))
    with conn.cursor() as cur:
        cur.executemany(
            "INSERT INTO rag.chunks "
            "(doc_id, workspace_id, source, chunk_index, content, embedding, source_update_at) "
            "VALUES (%s, %s, %s, %s, %s, %s::vector, %s)",
            [(doc_id, workspace_id, title, i, c, rag.vec(v), updated_at) for i, (c, v) in enumerate(zip(chunks, vectors))]
        )
    return True

def sync(conn) -> int:
    pending = conn.execute(PENDING_SQL, (MAX_DOCS_PER_CYCLE,)).fetchall()
    conn.commit()
    if pending:
        logger.info("Found %d source document(s) to index", len(pending))

    done = 0
    for doc_id, workspace_id, title, body, updated_at in pending:
        try:
            stored = store(conn, doc_id, workspace_id, title, body, updated_at)
            conn.commit()
            done += 1
            if stored:
                logger.info("Indexed document %s", doc_id)
        except Exception:
            conn.rollback()
            logger.exception("Indexing document %s failed", doc_id)
    return done

def run() -> None:
    while True:
        try:
            logger.info("Connecting RAG worker to PostgreSQL")
            with psycopg.connect(config.DATABASE_URL, autocommit=True) as listener,\
                psycopg.connect(config.DATABASE_URL) as conn:
                listener.execute("LISTEN rag_changed")
                logger.info("Listening for rag_changed notifications")
                while True:
                    while sync(conn):
                        pass
                    for _ in listener.notifies(timeout=WAKE_UP_EVERY, stop_after=1):
                        logger.info("Received rag_changed notification")

        except Exception as e:
            logger.exception(f"[WORKER] stopped because {e}; restarting in 5 s")
            time.sleep(5)
