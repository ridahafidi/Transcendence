CREATE EXTENSION IF NOT EXISTS vector;

CREATE SCHEMA IF NOT EXISTS rag;

CREATE TABLE rag.source (
    doc_id TEXT PRIMARY KEY,
    workspace_id BIGINT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    update_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX rag_source_workspace_id_idx ON rag.source(workspace_id);

CREATE TABLE rag.chunks (
    doc_id TEXT NOT NULL REFERENCES rag.source(doc_id) ON DELETE CASCADE,
    workspace_id BIGINT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    source TEXT NOT NULL,
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    embedding vector NOT NULL,
    source_update_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (doc_id, chunk_index)
);

CREATE INDEX rag_chunks_workspace_id_idx ON rag.chunks(workspace_id);

CREATE OR REPLACE FUNCTION rag.sync_workspace_source() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        DELETE FROM rag.source WHERE doc_id = 'workspace:' || OLD.id::TEXT;
        PERFORM pg_notify('rag_changed', OLD.id::TEXT);
        RETURN OLD;
    END IF;

    INSERT INTO rag.source (doc_id, workspace_id, title, body, update_at)
    VALUES (
        'workspace:' || NEW.id::TEXT,
        NEW.id,
        NEW.name,
        concat_ws(E'\n\n', 'Workspace: ' || NEW.name, NULLIF(NEW.description, '')),
        NOW()
    )
    ON CONFLICT (doc_id) DO UPDATE
    SET workspace_id = EXCLUDED.workspace_id,
        title = EXCLUDED.title,
        body = EXCLUDED.body,
        update_at = CASE
            WHEN (rag.source.title, rag.source.body, rag.source.workspace_id)
                 IS DISTINCT FROM (EXCLUDED.title, EXCLUDED.body, EXCLUDED.workspace_id)
            THEN NOW() ELSE rag.source.update_at END;

    PERFORM pg_notify('rag_changed', NEW.id::TEXT);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION rag.sync_task_source() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        DELETE FROM rag.source WHERE doc_id = 'task:' || OLD.id::TEXT;
        PERFORM pg_notify('rag_changed', OLD.workspace_id::TEXT);
        RETURN OLD;
    END IF;

    INSERT INTO rag.source (doc_id, workspace_id, title, body, update_at)
    VALUES (
        'task:' || NEW.id::TEXT,
        NEW.workspace_id,
        NEW.title,
        concat_ws(
            E'\n\n',
            'Task: ' || NEW.title,
            NULLIF(NEW.description, ''),
            'Status: ' || NEW.status,
            'Priority: ' || NEW.priority,
            CASE WHEN NEW.due_date IS NOT NULL THEN 'Due: ' || NEW.due_date::TEXT END
        ),
        NOW()
    )
    ON CONFLICT (doc_id) DO UPDATE
    SET workspace_id = EXCLUDED.workspace_id,
        title = EXCLUDED.title,
        body = EXCLUDED.body,
        update_at = CASE
            WHEN (rag.source.title, rag.source.body, rag.source.workspace_id)
                 IS DISTINCT FROM (EXCLUDED.title, EXCLUDED.body, EXCLUDED.workspace_id)
            THEN NOW() ELSE rag.source.update_at END;

    PERFORM pg_notify('rag_changed', NEW.workspace_id::TEXT);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER workspaces_rag_source
AFTER INSERT OR UPDATE OR DELETE ON workspaces
FOR EACH ROW EXECUTE FUNCTION rag.sync_workspace_source();

CREATE TRIGGER tasks_rag_source
AFTER INSERT OR UPDATE OR DELETE ON tasks
FOR EACH ROW EXECUTE FUNCTION rag.sync_task_source();

INSERT INTO rag.source (doc_id, workspace_id, title, body, update_at)
SELECT
    'workspace:' || id::TEXT,
    id,
    name,
    concat_ws(E'\n\n', 'Workspace: ' || name, NULLIF(description, '')),
    NOW()
FROM workspaces
ON CONFLICT (doc_id) DO UPDATE
SET workspace_id = EXCLUDED.workspace_id,
    title = EXCLUDED.title,
    body = EXCLUDED.body,
    update_at = EXCLUDED.update_at;

INSERT INTO rag.source (doc_id, workspace_id, title, body, update_at)
SELECT
    'task:' || id::TEXT,
    workspace_id,
    title,
    concat_ws(
        E'\n\n',
        'Task: ' || title,
        NULLIF(description, ''),
        'Status: ' || status,
        'Priority: ' || priority,
        CASE WHEN due_date IS NOT NULL THEN 'Due: ' || due_date::TEXT END
    ),
    updated_at
FROM tasks
ON CONFLICT (doc_id) DO UPDATE
SET workspace_id = EXCLUDED.workspace_id,
    title = EXCLUDED.title,
    body = EXCLUDED.body,
    update_at = EXCLUDED.update_at;

CREATE OR REPLACE FUNCTION rag.remove_empty_source_chunks() RETURNS trigger AS $$
BEGIN
    IF length(btrim(NEW.body)) = 0 THEN
        DELETE FROM rag.chunks WHERE doc_id = NEW.doc_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER rag_remove_empty_source_chunks
AFTER INSERT OR UPDATE ON rag.source
FOR EACH ROW EXECUTE FUNCTION rag.remove_empty_source_chunks();

DELETE FROM rag.chunks c
USING rag.source s
WHERE s.doc_id = c.doc_id
    AND length(btrim(s.body)) = 0;
