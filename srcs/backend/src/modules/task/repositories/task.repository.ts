import { pool } from "@/config/database";
import type { PoolClient } from "pg";
import type { CreateTaskInput, UpdateTaskInput } from "@repo/contracts";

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
export async function createTask(
  workspaceId: string,
  requesterId: string,
  data: CreateTaskInput,
  client: PoolClient,
) {
  const result = await client.query(
    `
    WITH new_task AS (
      INSERT INTO tasks (
        workspace_id,
        created_by,
        title,
        description,
        status,
        priority,
        assignee_id,
        due_date
      )
      SELECT $1, $2, $3, $4, $5, $6, $7, $8
      WHERE EXISTS (
        SELECT 1
        FROM workspace_members
        WHERE workspace_id = $1
          AND user_id = $2
      )
      AND (
        $7::BIGINT IS NULL
        OR EXISTS (
          SELECT 1
          FROM workspace_members
          WHERE workspace_id = $1
            AND user_id = $7
        )
      )
      RETURNING *
    )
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

    FROM new_task AS t
    LEFT JOIN users AS u
      ON u.id = t.assignee_id;
    `,
    [
      workspaceId,
      requesterId,
      data.title,
      data.description,
      data.status,
      data.priority,
      data.assigneeId,
      data.dueDate,
    ],
  );

  return result.rows[0] ?? null;
}
export async function findTask(workspaceId: string, taskId: string) {
  const result = await pool.query(
    `
    SELECT id::TEXT AS id, version
    FROM tasks
    WHERE workspace_id = $1
      AND id = $2
    `,
    [workspaceId, taskId],
  );

  return result.rows[0] ?? null;
}

export async function updateTask(
  workspaceId: string,
  taskId: string,
  requesterId: string,
  data: UpdateTaskInput,
  client: PoolClient,
) {
  const values: unknown[] = [workspaceId, taskId, requesterId, data.version];

  const updates: string[] = [];

  const fields = {
    title: "title",
    description: "description",
    status: "status",
    priority: "priority",
    assigneeId: "assignee_id",
    dueDate: "due_date",
  } as const;

  for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
    if (data[key] !== undefined) {
      values.push(data[key]);

      updates.push(`${fields[key]} = $${values.length}`);
    }
  }

  updates.push("version = t.version + 1");
  updates.push("updated_at = NOW()");

  // Used to recheck assignee membership.
  values.push(data.assigneeId ?? null);
  const assigneeParam = `$${values.length}`;

  const result = await client.query(
    `
    WITH old AS (
      SELECT assignee_id
      FROM tasks
      WHERE workspace_id = $1
        AND id = $2
    ),
    updated_task AS (
      UPDATE tasks AS t
      SET ${updates.join(", ")}
      WHERE t.workspace_id = $1
        AND t.id = $2
        AND t.version = $4

        AND EXISTS (
          SELECT 1
          FROM workspace_members AS wm
          WHERE wm.workspace_id = t.workspace_id
            AND wm.user_id = $3
        )

        AND (
          ${assigneeParam}::BIGINT IS NULL
          OR EXISTS (
            SELECT 1
            FROM workspace_members AS wm
            WHERE wm.workspace_id = t.workspace_id
              AND wm.user_id = ${assigneeParam}
          )
        )

      RETURNING *
    )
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
      old.assignee_id::TEXT AS "previousAssigneeId",
      t.created_by::TEXT AS "createdBy",
      t.due_date AS "dueDate",
      t.created_at AS "createdAt",
      t.updated_at AS "updatedAt",
      t.version

    FROM updated_task AS t
    CROSS JOIN old
    LEFT JOIN users AS u
      ON u.id = t.assignee_id;
    `,
    values,
  );

  return result.rows[0] ?? null;
}

export async function deleteTask(
  workspaceId: string,
  taskId: string,
  requesterId: string,
): Promise<boolean> {
  const result = await pool.query(
    `
    DELETE FROM tasks AS t
    USING workspace_members AS wm
    WHERE t.workspace_id = $1
      AND t.id = $2
      AND wm.workspace_id = t.workspace_id
      AND wm.user_id = $3
      AND (
        wm.role IN ('OWNER', 'MODERATOR')
        OR t.created_by = $3
      );
    `,
    [workspaceId, taskId, requesterId],
  );

  return result.rowCount === 1;
}

export async function getTaskWorkspaceId(taskId: string): Promise<string | null> {
  const result = await pool.query(
    `
    SELECT workspace_id::TEXT AS "workspaceId"
    FROM tasks
    WHERE id = $1
    `,
    [taskId],
  );

  return result.rows[0]?.workspaceId ?? null;
}

export async function getTask(workspaceId: string, taskId: string) {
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
      AND t.id = $2;
    `,
    [workspaceId, taskId],
  );

  return result.rows[0] ?? null;
}
