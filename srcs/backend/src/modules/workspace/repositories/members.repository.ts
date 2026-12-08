import { pool } from "@/config/database";
import type { AddMemberInput } from "@repo/shared";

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

export async function getMemberRole(
  workspaceId: string,
  requesterId: string,
): Promise<WorkspaceMember["role"] | null> {
  const result = await pool.query<{ role: WorkspaceMember["role"] }>(
    `
      SELECT role
      FROM workspace_members
      WHERE workspace_id = $1 AND user_id = $2
    `,
    [workspaceId, requesterId],
  );

  return result.rows[0]?.role ?? null;
}

export async function findUserByUsername(
  username: string,
): Promise<{ id: string } | null> {
  const result = await pool.query<{ id: string }>(
    `
      SELECT id::TEXT AS id
      FROM users
      WHERE username = $1
        AND is_active = TRUE
    `,
    [username],
  );

  return result.rows[0] ?? null;
}
export async function addMember(
  workspaceId: string,
  targetUserId: string,
  role: AddMemberInput["role"],
) {
  const result = await pool.query(
    `
    INSERT INTO workspace_members (
      workspace_id,
      user_id,
      role
    )
    VALUES ($1, $2, $3)
    RETURNING
      user_id::TEXT AS "userId",
      role,
      joined_at AS "joinedAt";
  `,
    [workspaceId, targetUserId, role],
  );

  return result.rows[0] ?? null;
}
