ALTER TABLE conversations
ADD COLUMN friendship_id BIGINT
REFERENCES friendships(id)
ON DELETE CASCADE;

ALTER TABLE conversations
ADD CONSTRAINT uq_conversation_friendship
UNIQUE (friendship_id);

ALTER TABLE conversations
ADD CONSTRAINT chk_conversation_relationship
CHECK (
    (
        type = 'DIRECT'
        AND friendship_id IS NOT NULL
        AND workspace_id IS NULL
    )
    OR
    (
        type = 'WORKSPACE_CHANNEL'
        AND workspace_id IS NOT NULL
        AND friendship_id IS NULL
    )
);