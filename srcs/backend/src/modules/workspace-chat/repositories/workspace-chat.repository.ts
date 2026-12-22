import { pool } from "@/config/database";

import type { WorkspaceMessage } from "@/modules/workspace-chat/types/workspace-chat.types";

import type { WorkspaceMessageRow } from "../types/workspace-chat.types";

export async function getWorkspaceConversation(
  workspaceId: string,
  userId: string,
): Promise<{ id: string } | null> {
  const result = await pool.query<{ id: string }>(
    `
      SELECT c.id::TEXT AS id
      FROM conversations c
      JOIN workspace_members wm
        ON wm.workspace_id = c.workspace_id
      WHERE c.workspace_id = $1
        AND c.type = 'WORKSPACE_CHANNEL'
        AND wm.user_id = $2
    `,
    [workspaceId, userId],
  );

  return result.rows[0] ?? null;
}

export async function getWorkspaceMessages(
  conversationId: string,
  userId: string,
  limit: number,
  before?: string,
): Promise<WorkspaceMessage[]> {
  const result = await pool.query<WorkspaceMessageRow>(
    `
      SELECT
        m.id::TEXT AS id,
        c.workspace_id::TEXT AS "workspaceId",
        m.content,
        json_build_object(
          'id', u.id::TEXT,
          'username', u.username,
          'displayName', u.display_name,
          'badgeColor', u.badge_color
        ) AS sender,
        m.created_at AS "createdAt"
      FROM messages m
      JOIN conversations c
        ON c.id = m.conversation_id
      JOIN users u
        ON u.id = m.sender_id
      WHERE m.conversation_id = $1
        AND c.type = 'WORKSPACE_CHANNEL'
        AND EXISTS (
          SELECT 1
          FROM workspace_members wm
          WHERE wm.workspace_id = c.workspace_id
            AND wm.user_id = $2
        )
        AND ($3::BIGINT IS NULL OR m.id < $3::BIGINT)
      ORDER BY m.id DESC
      LIMIT $4
    `,
    [conversationId, userId, before ?? null, limit],
  );

  return result.rows.map((row: WorkspaceMessageRow) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
  }));
}
export async function createWorkspaceMessage(
  workspaceId: string,
  userId: string,
  content: string,
): Promise<WorkspaceMessage | null> {
  const result = await pool.query<WorkspaceMessageRow>(
    `
      WITH inserted_message AS (
        INSERT INTO messages (
          conversation_id,
          sender_id,
          content
        )
        SELECT
          c.id,
          $2,
          $3
        FROM conversations c
        JOIN workspace_members wm
          ON wm.workspace_id = c.workspace_id
        WHERE c.workspace_id = $1
          AND c.type = 'WORKSPACE_CHANNEL'
          AND wm.user_id = $2
        RETURNING *
      )
      SELECT
        m.id::TEXT AS id,
        c.workspace_id::TEXT AS "workspaceId",
        m.content,
        json_build_object(
          'id', u.id::TEXT,
          'username', u.username,
          'displayName', u.display_name,
          'badgeColor', u.badge_color
        ) AS sender,
        m.created_at AS "createdAt"
      FROM inserted_message m
      JOIN conversations c
        ON c.id = m.conversation_id
      JOIN users u
        ON u.id = m.sender_id
    `,
    [workspaceId, userId, content],
  );

  const row = result.rows[0];

  if (!row) return null;

  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getWorkspaceMemberIds(workspaceId: string, senderId: string): Promise<string[]> {

  const result = await pool.query<{ userId: string }>(
    `
      SELECT user_id::TEXT AS "userId"
      FROM workspace_members
      WHERE workspace_id = $1
        AND user_id != $2
    `,
    [workspaceId, senderId]
  );

  return result.rows.map((row) => row.userId);
}
