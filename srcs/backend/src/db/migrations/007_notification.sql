CREATE INDEX IF NOT EXISTS idx_notifications_user_id_id
ON notifications (user_id, id DESC);