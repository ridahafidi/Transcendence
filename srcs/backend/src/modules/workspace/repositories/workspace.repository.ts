import { pool } from "@/config/database";
import { AppError } from "@/errors/app-error";
import { ForbiddenError } from "@/errors/http-errors";
import type { UpdateWorkspaceInput, WorkspaceQuery } from "@repo/contracts";
import type { PoolClient } from "pg";

const filterConditions: Record<WorkspaceQuery["filter"], string> = {
  all: "TRUE",
  with_tasks: `
    EXISTS (
      SELECT 1 FROM tasks WHERE workspace_id = w.id
    )
  `,
  without_tasks: `
    NOT EXISTS (
      SELECT 1 FROM tasks WHERE workspace_id = w.id
    )
  `,
};

const sortConditions: Record<WorkspaceQuery["sort"], string> = {
  name: "LOWER(w.name) ASC, w.id DESC",
  tasks: "COALESCE(t.task_count, 0) DESC, w.id DESC",
  recent: "w.created_at DESC, w.id DESC",
};

export async function getWorkspacesByUserId(
  userId: string,
  data: WorkspaceQuery,
) {
  const { page, limit, filter, sort } = data;
  const offset = (page - 1) * limit;

  const query = `
    SELECT
      w.id::TEXT AS id,
      w.name,
      w.description,

      COALESCE(t.task_count, 0)::INT AS "taskCount",

      CASE
        WHEN COALESCE(t.task_count, 0) = 0 THEN 0
        ELSE ROUND(
          t.done_count * 100.0 / t.task_count
        )::INT
      END AS "progressPercentage",

      COALESCE(m.members, '[]'::JSON) AS members

    FROM workspaces w

    JOIN workspace_members wm
      ON wm.workspace_id = w.id

    LEFT JOIN LATERAL (
      SELECT
        COUNT(*) AS task_count,
        COUNT(*) FILTER (WHERE status = 'DONE') AS done_count
      FROM tasks
      WHERE workspace_id = w.id
    ) t ON TRUE

    LEFT JOIN LATERAL (
      SELECT
        JSON_AGG(
          JSON_BUILD_OBJECT(
            'id', u.id::TEXT,
            'name', COALESCE(u.display_name, u.username),
            'badgeColor', u.badge_color
          )
          ORDER BY wm2.joined_at
        ) AS members

      FROM workspace_members wm2
      JOIN users u ON u.id = wm2.user_id
      WHERE wm2.workspace_id = w.id
    ) m ON TRUE

    WHERE wm.user_id = $1
      AND ${filterConditions[filter]}

    ORDER BY ${sortConditions[sort]}

    LIMIT $2 OFFSET $3
  `;

  const result = await pool.query(query, [
    userId,
    limit,
    offset,
  ]);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM workspaces w
      JOIN workspace_members wm ON wm.workspace_id = w.id
      WHERE wm.user_id = $1
        AND ${filterConditions[filter]}
    `,
    [userId],
  );

  const total = countResult.rows[0].total;

  return {
    workspaces: result.rows,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getWorkspaceById(workspaceId: string, userId: string) {
  const result = await pool.query(
    `
    SELECT
      w.id::TEXT AS id,
      w.name,
      w.description,
      COALESCE(t.task_count, 0)::INT AS "taskCount",
      CASE
        WHEN COALESCE(t.task_count, 0) = 0 THEN 0
        ELSE ROUND(t.done_count * 100.0 / t.task_count)::INT
      END AS "progressPercentage",
      COALESCE(m.members, '[]'::JSON) AS members
    FROM workspaces w
    JOIN workspace_members wm
      ON wm.workspace_id = w.id
    LEFT JOIN LATERAL (
      SELECT
        COUNT(*) AS task_count,
        COUNT(*) FILTER (WHERE status = 'DONE') AS done_count
      FROM tasks
      WHERE workspace_id = w.id
    ) t ON TRUE
    LEFT JOIN LATERAL (
      SELECT JSON_AGG(
        JSON_BUILD_OBJECT(
          'id', u.id::TEXT,
          'name', COALESCE(u.display_name, u.username),
          'badgeColor', u.badge_color
        )
        ORDER BY wm2.joined_at
      ) AS members
      FROM workspace_members wm2
      JOIN users u ON u.id = wm2.user_id
      WHERE wm2.workspace_id = w.id
    ) m ON TRUE
    WHERE w.id = $1 AND wm.user_id = $2
    `,
    [workspaceId, userId],
  );

  return result.rows[0] ?? null;
}

export async function createWorkspace(
  ownerId: string,
  name: string,
  description?: string,
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const workspaceResult = await client.query(
      `
        INSERT INTO workspaces (name, description, created_by) VALUES ($1, $2, $3)
        RETURNING id, name, description`,
      [name, description?.trim() || null, ownerId], // descirption? => if the description null or undefined it returns undefined instead of throwing an error inside trim()
    );
    const workspace = workspaceResult.rows[0];
    if (!workspace) {
      throw new AppError("Failed to create workspace");
    }

    await client.query(
      `
       INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, 'OWNER')`,
      [workspace.id, ownerId],
    );

    await client.query(
      `
        INSERT INTO conversations (type, workspace_id)
        VALUES ('WORKSPACE_CHANNEL', $1)
      `,
      [workspace.id],
    );

    const ownerResult = await client.query(
      `
        SELECT
          u.id::TEXT AS id,
          COALESCE(u.display_name, u.username) AS name,
          u.badge_color AS "badgeColor"
        FROM users u
        WHERE u.id = $1
      `,
      [ownerId],
    );
    await client.query("COMMIT");

    const members = ownerResult.rows[0] ? [ownerResult.rows[0]] : []; // getting the user who created the workspace info

    return {
      id: workspace.id,
      name: workspace.name,
      description: workspace.description,
      taskCount: 0,
      progressPercentage: 0,
      members,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Create workspace error: ", error); // ? DEBUG
    throw new AppError("Failed to create workspace");
  } finally {
    client.release();
  }
}

export async function deleteWorkspace(workspaceId: string, userId: string) {
  const result = await pool.query(
    `DELETE FROM workspaces w
     USING workspace_members wm
     WHERE w.id = $1
       AND wm.workspace_id = w.id
       AND wm.user_id = $2
       AND wm.role = 'OWNER'`,
    [workspaceId, userId],
  );

  if (result.rowCount === 0) {
    throw new ForbiddenError("Only the owner can delete this workspace");
  }
}

export async function updateWorkspace(
  workspaceId: string,
  userId: string,
  data: UpdateWorkspaceInput,
) {
  const result = await pool.query(
    `
    UPDATE workspaces AS w
    SET
      name = COALESCE($3, w.name),
      description = COALESCE($4, w.description)
    FROM workspace_members AS wm
    WHERE w.id = $1
      AND wm.workspace_id = w.id
      AND wm.user_id = $2
      AND wm.role IN ('OWNER', 'MODERATOR')
    RETURNING w.id::TEXT AS id, w.name, w.description;
    `,
    [workspaceId, userId, data.name ?? null, data.description ?? null],
  );

  if (result.rowCount === 0) {
    throw new ForbiddenError(
      "You do not have permission to update this workspace",
    );
  }

  return result.rows[0];
}

export async function getWorkspaceName(
  workspaceId: string,
  client: PoolClient,
): Promise<string | null> {
  const result = await client.query<{ name: string }>(
    `
    SELECT name
    FROM workspaces
    WHERE id = $1
    `,
    [workspaceId],
  );
  return result.rows[0]?.name ?? null;
}
