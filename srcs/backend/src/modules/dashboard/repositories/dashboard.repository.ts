import { pool } from "@/config/database";
import type {
  DashboardSummary,
  TasksByStatus,
  DashboardDateRange,
  DashboardActivity,
} from "@/modules/dashboard/types/dashboard.types";
import type { DashboardTask } from "@/modules/dashboard/types/dashboard.types";

type DashboardTaskRow = Omit<DashboardTask, "dueDate"> & {
  dueDate: Date | null;
};

type TaskStats = Pick<
  DashboardSummary,
  "activeTasks" | "completedTasks" | "overdueTasks"
> & {
  tasksByStatus: TasksByStatus;
}; // creates a new type that includes only the specified properties from DashboardSummary and adds tasksByStatus

interface DailyActivity {
  date: string;
  tasksCreated: number;
  messagesSent: number;
}
type DashboardActivityRow = Omit<DashboardActivity, "occurredAt"> & {
  occurredAt: Date;
};

export async function getTaskStats(
  userId: string,
  workspaceId?: string,
): Promise<TaskStats> {
  const { rows } = await pool.query<TaskStats>(
    `
    SELECT
      COUNT(*) FILTER (
        WHERE t.status IN ('TODO', 'IN_PROGRESS')
      )::INT AS "activeTasks",

      COUNT(*) FILTER (
        WHERE t.status = 'DONE'
          AND t.assignee_id = $1
      )::INT AS "completedTasks",

      COUNT(*) FILTER (
        WHERE t.status != 'DONE'
          AND t.due_date < NOW()
      )::INT AS "overdueTasks",

      JSON_BUILD_OBJECT(
        'TODO', COUNT(*) FILTER (
          WHERE t.status = 'TODO'
        )::INT,

        'IN_PROGRESS', COUNT(*) FILTER (
          WHERE t.status = 'IN_PROGRESS'
        )::INT,

        'DONE', COUNT(*) FILTER (
          WHERE t.status = 'DONE'
        )::INT
      ) AS "tasksByStatus"

    FROM tasks t

    JOIN workspace_members wm
      ON wm.workspace_id = t.workspace_id

    WHERE wm.user_id = $1
      AND ($2::BIGINT IS NULL OR t.workspace_id = $2)
    `,
    [userId, workspaceId ?? null],
  );

  return rows[0]!;
}

/**
 * Gets the distinct member IDs from the user's accessible workspaces.
 *
 * @param userId User ID used to find associated workspaces.
 * @param workspaceId Optional workspace ID for a scoped member list.
 */
export async function getWorkspaceMemberIds(
  userId: string,
  workspaceId?: string,
): Promise<string[]> {
  const { rows } = await pool.query<{ id: string }>(
    `
    SELECT DISTINCT
      wm2.user_id::TEXT AS id

    FROM workspace_members wm1

    JOIN workspace_members wm2
      ON wm2.workspace_id = wm1.workspace_id

    WHERE wm1.user_id = $1
      AND ($2::BIGINT IS NULL OR wm1.workspace_id = $2)
    `,
    [userId, workspaceId ?? null],
  );

  return rows.map((row) => row.id);
}

/**
 * Retrieves daily activity counts for tasks created and messages sent within a specified date range.
 *
 * @param userId The ID of the user for whom to retrieve activity.
 * @param workspaceId Optional workspace ID to filter activity by a specific workspace.
 * @param dateRange The date range for which to retrieve activity counts.
 * @returns A promise that resolves to an array of DailyActivity objects, each containing the date, tasks created, and messages sent.
 */
export async function getDailyActivity(
  userId: string,
  workspaceId: string | undefined,
  dateRange: DashboardDateRange,
): Promise<DailyActivity[]> {
  const { rows } = await pool.query<DailyActivity>(
    `
    WITH scoped_workspaces AS (
      SELECT workspace_id
      FROM workspace_members
      WHERE user_id = $1
        AND ($2::BIGINT IS NULL OR workspace_id = $2)
    ),

    days AS (
      SELECT ($3::DATE + offset_days) AS day
      FROM GENERATE_SERIES(
        0,
        $4::DATE - $3::DATE
      ) AS gs(offset_days)
    ),

    task_counts AS (
      SELECT
        (t.created_at AT TIME ZONE 'UTC')::DATE AS day,
        COUNT(*)::INT AS count

      FROM tasks t

      JOIN scoped_workspaces sw
        ON sw.workspace_id = t.workspace_id

      WHERE t.created_at >= (
        $3::DATE::TIMESTAMP AT TIME ZONE 'UTC'
      )
        AND t.created_at < (
          ($4::DATE + 1)::TIMESTAMP AT TIME ZONE 'UTC'
        )

      GROUP BY 1
    ),

    message_counts AS (
      SELECT
        (m.created_at AT TIME ZONE 'UTC')::DATE AS day,
        COUNT(*)::INT AS count

      FROM messages m

      JOIN conversations c
        ON c.id = m.conversation_id

      JOIN scoped_workspaces sw
        ON sw.workspace_id = c.workspace_id

      WHERE c.type = 'WORKSPACE_CHANNEL'
        AND m.created_at >= (
          $3::DATE::TIMESTAMP AT TIME ZONE 'UTC'
        )
        AND m.created_at < (
          ($4::DATE + 1)::TIMESTAMP AT TIME ZONE 'UTC'
        )

      GROUP BY 1
    )

    SELECT
      TO_CHAR(d.day, 'YYYY-MM-DD') AS date,
      COALESCE(t.count, 0) AS "tasksCreated",
      COALESCE(m.count, 0) AS "messagesSent"

    FROM days d

    LEFT JOIN task_counts t ON t.day = d.day
    LEFT JOIN message_counts m ON m.day = d.day

    ORDER BY d.day ASC
    `,
    [userId, workspaceId ?? null, dateRange.from, dateRange.to],
  );

  return rows;
}

/**
 * Retrieves the tasks assigned to a specific user.
 * @param userId The ID of the user for whom to retrieve tasks.
 * @param workspaceId Optional workspace ID to filter tasks by a specific workspace.
 * @returns A promise that resolves to an array of DashboardTask objects.
 */
export async function getMyTasks(
  userId: string,
  workspaceId?: string,
): Promise<DashboardTask[]> {
  const { rows } = await pool.query<DashboardTaskRow>(
    `
    SELECT
      t.id::TEXT AS id,
      t.title,
      t.workspace_id::TEXT AS "workspaceId",
      w.name AS "workspaceName",
      t.status,
      t.priority,
      t.due_date AS "dueDate"

    FROM tasks t

    JOIN workspaces w
      ON w.id = t.workspace_id

    JOIN workspace_members wm
      ON wm.workspace_id = t.workspace_id

    WHERE wm.user_id = $1
      AND t.assignee_id = $1
      AND t.status IN ('TODO', 'IN_PROGRESS')
      AND ($2::BIGINT IS NULL OR t.workspace_id = $2)

    ORDER BY
      t.due_date ASC NULLS LAST,
      t.created_at DESC,
      t.id DESC

    LIMIT 20
    `,
    [userId, workspaceId ?? null],
  );

  return rows.map((row) => ({
    ...row,
    dueDate: row.dueDate?.toISOString() ?? null,
  }));
}

/**
 * Retrieves the recent activities for a specific user.
 * @param userId The ID of the user for whom to retrieve activities.
 * @param workspaceId Optional workspace ID to filter activities by a specific workspace.
 * @returns A promise that resolves to an array of DashboardActivity objects.
 */

export async function getRecentActivity(
  userId: string,
  workspaceId?: string,
): Promise<DashboardActivity[]> {
  const { rows } = await pool.query<DashboardActivityRow>(
    `
    WITH scoped_workspaces AS (
      SELECT workspace_id
      FROM workspace_members
      WHERE user_id = $1
        AND ($2::BIGINT IS NULL OR workspace_id = $2)
    ),

    activities AS (
      SELECT
        t.id AS entity_id,
        'TASK_CREATED' AS type,
        t.created_by AS actor_id,
        t.workspace_id,
        t.id AS task_id,
        t.title AS task_title,
        t.created_at AS occurred_at

      FROM tasks t

      JOIN scoped_workspaces sw
        ON sw.workspace_id = t.workspace_id

      UNION ALL

      SELECT
        wm.id AS entity_id,
        'MEMBER_JOINED' AS type,
        wm.user_id AS actor_id,
        wm.workspace_id,
        NULL::BIGINT AS task_id,
        NULL::TEXT AS task_title,
        wm.joined_at AS occurred_at

      FROM workspace_members wm

      JOIN scoped_workspaces sw
        ON sw.workspace_id = wm.workspace_id
    )

    SELECT
      CONCAT(a.type, ':', a.entity_id) AS id,
      a.type,
      a.actor_id::TEXT AS "actorId",
      COALESCE(u.display_name, u.username) AS "actorName",
      a.workspace_id::TEXT AS "workspaceId",
      w.name AS "workspaceName",
      a.task_id::TEXT AS "taskId",
      a.task_title AS "taskTitle",
      a.occurred_at AS "occurredAt"

    FROM activities a

    LEFT JOIN users u
      ON u.id = a.actor_id

    JOIN workspaces w
      ON w.id = a.workspace_id

    ORDER BY
      a.occurred_at DESC,
      a.type ASC,
      a.entity_id DESC

    LIMIT 10
    `,
    [userId, workspaceId ?? null],
  );

  return rows.map((row) => ({
    ...row,
    occurredAt: row.occurredAt.toISOString(),
  }));
}

export async function getMemberIdsByWorkspace(
  workspaceId: string,
): Promise<string[]> {
  const { rows } = await pool.query<{ id: string }>(
    `
    SELECT user_id::TEXT AS id
    FROM workspace_members
    WHERE workspace_id = $1
    `,
    [workspaceId],
  );

  return rows.map((row) => row.id);
}