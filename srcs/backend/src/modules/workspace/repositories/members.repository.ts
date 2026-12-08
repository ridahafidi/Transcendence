import { pool } from "@/config/database";

export interface WorkspaceMember {
  id: string;
  username: string;
  displayName: string | null;
  badgeColor: string;
  role: "OWNER" | "MODERATOR" | "MEMBER";
  joinedAt: string;
}

export interface WorkspaceMembersResult {
  workspaceExists: boolean;
  isMember: boolean;
  members: WorkspaceMember[];
}

export async function getMembers(
  workspaceId: string,
  userId: string,
): Promise<WorkspaceMembersResult> {
  const result = await pool.query<WorkspaceMembersResult>(
    `
      SELECT
        EXISTS (
          SELECT 1
          FROM workspaces
          WHERE id = $1
        ) AS "workspaceExists",
        EXISTS (
          SELECT 1
          FROM workspace_members
          WHERE workspace_id = $1
            AND user_id = $2
        ) AS "isMember",
        COALESCE(
          (
            SELECT JSON_AGG(
              JSON_BUILD_OBJECT(
                'id', u.id::TEXT,
                'username', u.username,
                'displayName', u.display_name,
                'badgeColor', u.badge_color,
                'role', wm.role,
                'joinedAt', wm.joined_at
              )
              ORDER BY wm.joined_at, wm.id
            )
            FROM workspace_members wm
            JOIN users u ON u.id = wm.user_id
            WHERE wm.workspace_id = $1
          ),
          '[]'::JSON
        ) AS members
    `,
    [workspaceId, userId],
  );

  return result.rows[0];
}
