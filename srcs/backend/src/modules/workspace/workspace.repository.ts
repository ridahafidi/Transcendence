import { pool } from '@/config/database'
import { AppError } from '@/errors/app-error';

export async function getWorkspacesByUserId(userId: string) {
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

  ORDER BY w.created_at DESC
  `;

  const result = await pool.query(query, [userId]);

  return result.rows;
}
export async function createWorkspace(ownerId: string, name: string, description?: string) {
  
  const client = await pool.connect();

  try {

    await client.query('BEGIN');

    const workspaceResult = await client.query(
      `
        INSERT INTO workspaces (name, description, created_by) VALUES ($1, $2, $3)
        RETURNING id, name, description`,
      [name, description?.trim() || null, ownerId] // descirption? => if the description null or undefined it returns undefined instead of throwing an error inside trim() 
    );
    const workspace = workspaceResult.rows[0];
    console.log(workspace.rows);

    await client.query(
      `
       INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, 'OWNER')`
      , [workspace.id, ownerId]
    )
    await client.query('COMMIT')

    return (
      {
        id: workspace.id,
        name: workspace.name,
        description: workspace.description,
        taskCount: 0,
        progressPercentage: 0,
        members: [],
      }
    ) // !}
  }
  catch (error) {
    await client.query('ROLLBACK');
    console.error("Create workspace error: ", error); // ? DEBUG
    throw new AppError("Failed to create workspace");
  }
  finally {
    client.release();
  }
}