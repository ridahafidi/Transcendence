import type { PoolClient } from 'pg';
import type { FileRecord } from '@/modules/files/repositories/file.repository';

export interface AccessibleFileRecord extends FileRecord {
    can_delete: boolean;
}

export interface ListFilesOptions {
    scope: 'all' | 'mine' | 'workspace';
    workspaceId?: string;
    limit: number;
    offset: number;
}

export interface ListFilesResult {
    files: FileRecord[];
    total: number;
}

const fileColumns = `
    f.id::TEXT AS id,
    f.owner_id::TEXT AS owner_id,
    f.workspace_id::TEXT AS workspace_id,
    f.original_name,
    f.stored_name,
    f.mime_type,
    f.size_bytes::TEXT AS size_bytes,
    f.storage_path,
    f.visibility,
    f.created_at::TEXT AS created_at
`;

const fileVisibilityPredicate = `
    (
        (f.visibility = 'PRIVATE' AND f.workspace_id IS NULL AND f.owner_id = $1)
        OR
        (
            f.visibility = 'WORKSPACE'
            AND f.workspace_id IS NOT NULL
            AND EXISTS (
                SELECT 1
                FROM workspace_members AS wm
                WHERE wm.workspace_id = f.workspace_id
                  AND wm.user_id = $1
            )
        )
    )
`;

const nonAvatarPredicate = `
    NOT EXISTS (
        SELECT 1
        FROM users AS u
        WHERE u.avatar_file_id = f.id
    )
`;

export async function listFiles(
    client: PoolClient,
    userId: string,
    options: ListFilesOptions
): Promise<ListFilesResult> {
    const scopePredicate = options.scope === 'mine'
        ? `f.visibility = 'PRIVATE' AND f.workspace_id IS NULL AND f.owner_id = $1`
        : options.scope === 'workspace'
            ? `f.visibility = 'WORKSPACE' AND f.workspace_id IS NOT NULL
               AND EXISTS (
                   SELECT 1 FROM workspace_members AS wm
                   WHERE wm.workspace_id = f.workspace_id AND wm.user_id = $1
               )`
            : fileVisibilityPredicate;
    const workspacePredicate = options.workspaceId
        ? 'AND f.workspace_id = $2'
        : '';
    const values = options.workspaceId
        ? [userId, options.workspaceId, options.limit, options.offset]
        : [userId, options.limit, options.offset];
    const limitIndex = options.workspaceId ? 3 : 2;
    const offsetIndex = options.workspaceId ? 4 : 3;

    const filesResult = await client.query<FileRecord>(
        `SELECT ${fileColumns}
         FROM files AS f
         WHERE ${nonAvatarPredicate}
           AND (${scopePredicate})
           ${workspacePredicate}
         ORDER BY f.created_at DESC, f.id DESC
         LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
        values
    );
    const countResult = await client.query<{ total: string }>(
        `SELECT COUNT(*)::TEXT AS total
         FROM files AS f
         WHERE ${nonAvatarPredicate}
           AND (${scopePredicate})
           ${workspacePredicate}`,
        options.workspaceId ? [userId, options.workspaceId] : [userId]
    );

    return {
        files: filesResult.rows,
        total: Number(countResult.rows[0]?.total ?? 0)
    };
}

export async function findAccessibleFile(
    client: PoolClient,
    fileId: string,
    userId: string
): Promise<AccessibleFileRecord | null> {
    const result = await client.query<AccessibleFileRecord>(
        `SELECT
            ${fileColumns},
            (
                f.owner_id = $2
                OR wm.role IN ('OWNER', 'MODERATOR')
            ) AS can_delete
         FROM files AS f
         LEFT JOIN workspace_members AS wm
           ON wm.workspace_id = f.workspace_id
          AND wm.user_id = $2
         WHERE f.id = $1
           AND ${nonAvatarPredicate}
           AND (
               (f.visibility = 'PRIVATE' AND f.workspace_id IS NULL AND f.owner_id = $2)
               OR (
                   f.visibility = 'WORKSPACE'
                   AND f.workspace_id IS NOT NULL
                   AND wm.user_id = $2
               )
           )
         LIMIT 1`,
        [fileId, userId]
    );
    return result.rows[0] ?? null;
}

export async function deleteAccessibleFile(
    client: PoolClient,
    fileId: string,
    userId: string
): Promise<FileRecord | null> {
    const result = await client.query<FileRecord>(
        `DELETE FROM files AS f
         WHERE f.id = $1
           AND ${nonAvatarPredicate}
           AND (
               (f.visibility = 'PRIVATE' AND f.workspace_id IS NULL AND f.owner_id = $2)
               OR (
                   f.visibility = 'WORKSPACE'
                   AND f.workspace_id IS NOT NULL
                   AND EXISTS (
                       SELECT 1
                       FROM workspace_members AS visible_member
                       WHERE visible_member.workspace_id = f.workspace_id
                         AND visible_member.user_id = $2
                   )
               )
           )
           AND (
               f.owner_id = $2
               OR EXISTS (
                   SELECT 1
                   FROM workspace_members AS wm
                   WHERE wm.workspace_id = f.workspace_id
                     AND wm.user_id = $2
                     AND wm.role IN ('OWNER', 'MODERATOR')
               )
           )
         RETURNING
            f.id::TEXT AS id,
            f.owner_id::TEXT AS owner_id,
            f.workspace_id::TEXT AS workspace_id,
            f.original_name,
            f.stored_name,
            f.mime_type,
            f.size_bytes::TEXT AS size_bytes,
            f.storage_path,
            f.visibility,
            f.created_at::TEXT AS created_at`,
        [fileId, userId]
    );
    return result.rows[0] ?? null;
}

export async function isWorkspaceMember(
    client: PoolClient,
    workspaceId: string,
    userId: string
): Promise<boolean> {
    const result = await client.query(
        `SELECT 1
         FROM workspace_members
         WHERE workspace_id = $1 AND user_id = $2`,
        [workspaceId, userId]
    );
    return result.rowCount === 1;
}
