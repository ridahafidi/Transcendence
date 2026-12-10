CREATE UNIQUE INDEX uq_workspace_conversation
ON conversations (workspace_id)
WHERE type = 'WORKSPACE_CHANNEL';

CREATE INDEX idx_messages_conversation_id_id
ON messages (conversation_id, id DESC);

INSERT INTO conversations (type, workspace_id)
SELECT 'WORKSPACE_CHANNEL', w.id
FROM workspaces w
WHERE NOT EXISTS (
  SELECT 1
  FROM conversations c
  WHERE c.workspace_id = w.id
    AND c.type = 'WORKSPACE_CHANNEL'
);