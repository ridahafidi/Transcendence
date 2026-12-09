import { pool } from "@/config/database";

export async function getTasks(workspaceId: string, requesterId: string) {
  const result = await pool.query(
    `
    SELECT
      t.id::TEXT AS id,
      t.workspace_id::TEXT AS "workspaceId",
      t.title,
      t.description,
      t.status,
      t.priority,

      CASE
        WHEN u.id IS NULL THEN NULL
        ELSE JSON_BUILD_OBJECT(
          'id', u.id::TEXT,
          'username', u.username,
          'displayName', u.display_name,
          'badgeColor', u.badge_color
        )
      END AS assignee,

      t.created_by::TEXT AS "createdBy",
      t.due_date AS "dueDate",
      t.created_at AS "createdAt",
      t.updated_at AS "updatedAt",
      t.version

    FROM tasks AS t

    LEFT JOIN users AS u
      ON u.id = t.assignee_id

    WHERE t.workspace_id = $1
      AND EXISTS (
        SELECT 1
        FROM workspace_members AS wm
        WHERE wm.workspace_id = t.workspace_id
          AND wm.user_id = $2
      )

    ORDER BY t.created_at DESC, t.id DESC;
    `,
    [workspaceId, requesterId],
  );

  return result.rows;
}
