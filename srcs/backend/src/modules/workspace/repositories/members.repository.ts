import { pool } from "@/config/database";
import type { PoolClient } from "pg";
import type { AddMemberInput, UpdateMemberRoleInput } from "@repo/contracts";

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

export async function getUsernameById(
  userId: string,
  client: PoolClient,
): Promise<string | null> {
  const result = await client.query<{ username: string }>(
    `
      SELECT username::TEXT AS username
      FROM users
      WHERE id = $1
    `,
    [userId],
  );

  return result.rows[0]?.username ?? null;
}

export async function addMember(
  workspaceId: string,
  targetUserId: string,
  role: AddMemberInput["role"],
  client: PoolClient,
) {
  const result = await client.query(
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

export async function updateMemberRole(
  workspaceId: string,
  requesterId: string,
  targetUserId: string,
  role: UpdateMemberRoleInput["role"],
  client: PoolClient,
) {
  const result = await client.query(
    `
    UPDATE workspace_members AS target
    SET role = $4
    WHERE target.workspace_id = $1
      AND target.user_id = $3
      AND target.role != 'OWNER'
      AND EXISTS (
        SELECT 1
        FROM workspace_members AS requester
        WHERE requester.workspace_id = $1
          AND requester.user_id = $2
          AND requester.role = 'OWNER'
      )
    RETURNING
      target.user_id::TEXT AS "userId",
      target.role;
    `,
    [workspaceId, requesterId, targetUserId, role],
  );

  return result.rows[0] ?? null;
}

export async function transferOwnership(
  workspaceId: string,
  requesterId: string,
  targetUserId: string,
  client: PoolClient,
): Promise<{ userId: string; role: WorkspaceMember["role"] }[] | null> {
  await client.query(
    `
    SELECT id
    FROM workspaces
    WHERE id = $1
    FOR UPDATE
    `,
    [workspaceId],
  );

  const result = await client.query<{
    userId: string;
    role: WorkspaceMember["role"];
  }>(
    `
    UPDATE workspace_members AS member
    SET role = CASE
      WHEN member.user_id = $3 THEN 'OWNER'
      ELSE 'MODERATOR'
    END
    WHERE member.workspace_id = $1
      AND member.user_id IN ($2, $3)
      AND $2 <> $3
      AND (
        (member.user_id = $2 AND member.role = 'OWNER')
        OR (
          member.user_id = $3
          AND member.role IN ('MEMBER', 'MODERATOR')
        )
      )
      AND NOT EXISTS (
        SELECT 1
        FROM workspace_members AS other_owner
        WHERE other_owner.workspace_id = member.workspace_id
          AND other_owner.role = 'OWNER'
          AND other_owner.user_id <> $2
      )
      AND EXISTS (
        SELECT 1
        FROM workspace_members AS requester
        WHERE requester.workspace_id = $1
          AND requester.user_id = $2
          AND requester.role = 'OWNER'
      )
      AND EXISTS (
        SELECT 1
        FROM users AS target_user
        WHERE target_user.id = $3
          AND target_user.is_active = TRUE
      )
    RETURNING
      member.user_id::TEXT AS "userId",
      member.role
    `,
    [workspaceId, requesterId, targetUserId],
  );

  return result.rows.length === 2 ? result.rows : null;
}

export async function removeMember(
  workspaceId: string,
  requesterId: string,
  targetUserId: string,
  client: PoolClient,
): Promise<boolean> {
  const result = await client.query(
    `
    WITH removed_member AS (
        DELETE FROM workspace_members AS target
        USING workspace_members AS requester
        WHERE target.workspace_id = $1
          AND target.user_id = $3
          AND requester.workspace_id = $1
          AND requester.user_id = $2
          AND target.role != 'OWNER'
          AND (
            requester.role = 'OWNER'
            OR (
              requester.role = 'MODERATOR'
              AND target.role = 'MEMBER'
            )
          )
        RETURNING target.workspace_id, target.user_id
    ),
    unassigned_tasks AS (
        UPDATE tasks AS t
        SET assignee_id = NULL,
          updated_at = NOW(),
          version = t.version + 1
        FROM removed_member AS rm
        WHERE t.workspace_id = rm.workspace_id
          AND t.assignee_id = rm.user_id
    )
    SELECT user_id FROM removed_member;
    `,
    [workspaceId, requesterId, targetUserId],
  );

  return result.rowCount === 1;
}
