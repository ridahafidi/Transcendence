import type {PoolClient} from 'pg';

export interface CreateFileData {
    owner_id: string;
    workspace_id?: string | null;
    original_name: string;
    stored_name: string;
    mime_type: string;
    size_bytes: string;
    storage_path: string;
    visibility?: 'PRIVATE' | 'WORKSPACE';
}

export interface FileRecord {
    id: string;
    owner_id: string;
    workspace_id: string | null;
    original_name: string;
    stored_name: string;
    mime_type: string;
    size_bytes: string;
    storage_path: string;
    visibility: 'PRIVATE' | 'WORKSPACE';
    created_at: string;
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

export async function createFile(client: PoolClient, data: CreateFileData): Promise<FileRecord | null> {
    const result = await client.query<FileRecord>(
        `INSERT INTO files (
            owner_id,
            workspace_id,
            original_name,
            stored_name,
            mime_type,
            size_bytes,
            storage_path,
            visibility
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING
            id::TEXT AS id,
            owner_id::TEXT AS owner_id,
            workspace_id::TEXT AS workspace_id,
            original_name,
            stored_name,
            mime_type,
            size_bytes::TEXT AS size_bytes,
            storage_path,
            visibility,
            created_at::TEXT AS created_at;`,
        [
            data.owner_id,
            data.workspace_id ?? null,
            data.original_name,
            data.stored_name,
            data.mime_type,
            data.size_bytes,
            data.storage_path,
            data.visibility ?? (data.workspace_id ? 'WORKSPACE' : 'PRIVATE')
        ]
    );
    const file = result.rows[0];
    if (!file) {
        return null;
    }
    return file;
}

export async function findFileById(client: PoolClient, id: string): Promise<FileRecord | null> {
    const result = await client.query<FileRecord>(
        `SELECT
            ${fileColumns}
        FROM files AS f
        WHERE f.id = $1`,
        [id]
    );
    return result.rows[0] ?? null;
}

export async function findUserAvatarFile(client: PoolClient, userId: string): Promise<FileRecord | null> {
    const result = await client.query<FileRecord>(
        `SELECT
            ${fileColumns}
        FROM files AS f
        JOIN users AS u ON f.id = u.avatar_file_id AND f.owner_id = u.id
        WHERE u.id = $1`,
        [userId]
    );
    return result.rows[0] ?? null;
}

export async function updateUserAvatar(client: PoolClient, userId: string, fileId: string): Promise<boolean> {
    const result = await client.query(
        `UPDATE users
        SET avatar_file_id = $1
        WHERE id = $2`,[
            fileId,
            userId
        ]
    );
    return result.rowCount === 1;
}

export async function clearUserAvatar(client: PoolClient, userId: string): Promise<boolean> {
    const result = await client.query(
        `UPDATE users
        SET avatar_file_id = NULL
        WHERE id = $1`,[
            userId
        ]
    )
    return result.rowCount === 1;
}

export async function deleteFileRecord(client: PoolClient, fileId: string): Promise<boolean> {
    const result = await client.query(
        `DELETE FROM files
        WHERE id = $1`,[
            fileId
        ]
    );
    return result.rowCount === 1;
}