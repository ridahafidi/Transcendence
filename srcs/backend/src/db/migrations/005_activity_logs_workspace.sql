ALTER TABLE activity_logs
ADD COLUMN workspace_id BIGINT
REFERENCES workspaces(id)
ON DELETE SET NULL;

CREATE INDEX idx_activity_logs_workspace_created
ON activity_logs(workspace_id, created_at DESC);

CREATE INDEX idx_activity_logs_user_created
ON activity_logs(user_id, created_at DESC);

CREATE INDEX idx_activity_logs_action_created
ON activity_logs(action, created_at DESC);