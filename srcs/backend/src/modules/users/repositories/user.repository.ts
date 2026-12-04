import { pool } from '@/config/database';
import type { PoolClient } from 'pg';

export interface UpdateUserProfileData {
    username?: string;
    display_name?: string | null;
    bio?: string | null;
    badge_color?: string;
}


export interface UserProfile {
    id: string;
    username: string;
    email: string;
    display_name: string | null;
    global_role: string;
    created_at: Date;
    is_active: boolean;
    badge_color: string;
    bio: string | null;
    avatar_file_id: string | null;
}

export interface UserCredentials {
    id: string;
    email: string;
    password_hash: string | null;
    isActive: boolean;
}



export interface UpdateEmail {
    id: string;
    email: string;
}

export async function findUserCredentialsById(id: string): Promise<UserCredentials | null> {
    const result = await pool.query<UserCredentials>(
        `SELECT id, email, password_hash, isActive FROM users WHERE id = $1 LIMIT 1`,
        [id]
    );

    if (result.rows.length === 0) {
        return null;
    }

    return result.rows[0];

}



export async function updateUserEmail(id: string, newEmail: string): Promise<UpdateEmail | null> {
    const result = await pool.query<UpdateEmail>(
        `UPDATE users SET email = $1, updated_at = NOW() WHERE id = $2 RETURNING id, email`,
        [newEmail, id]
    );

    if (result.rows.length === 0) {
        return null;
    }

    return result.rows[0];
}

export async function updateUserPassword(id: string, client: PoolClient, newPasswordHash: string): Promise<boolean> {

    const result = await client.query(
        `UPDATE users SET password_hash = $1, updated_at =NOW() WHERE id = $2`,
        [newPasswordHash, id]
    );
    if (result.rowCount === 1) {
        return true;
    }
    return false;
}

export async function findUserById(id: string): Promise<UserProfile | null> {
    const result = await pool.query<UserProfile>(
        `SELECT
            id,
            username,
            email,
            display_name,
            global_role,
            created_at,
            is_active,
            badge_color,
            bio,
            avatar_file_id
         FROM users
         WHERE id = $1
         LIMIT 1`,
        [id]
    );

    return result.rows[0] ?? null;
}

export async function revokeAllUserRefreshTokens(client: PoolClient, userId: string): Promise<number> {
    const result = await client.query(
        `UPDATE refresh_tokens
         SET revoked_at = NOW()
         WHERE user_id = $1 AND revoked_at IS NULL`,
        [userId]
    );

    return result.rowCount ?? 0;
}


export async function updateUserProfile(id: string, data: UpdateUserProfileData): Promise<UserProfile | null> {
    const result = await pool.query<UserProfile>(
        `UPDATE users
            SET
                username = CASE WHEN $1 THEN $2 ELSE username END,
                display_name = CASE WHEN $3 THEN $4 ELSE display_name END,
                bio = CASE WHEN $5 THEN $6 ELSE bio END,
                badge_color = CASE WHEN $7 THEN $8 ELSE badge_color END
            WHERE id = $9
            RETURNING
                id,
                username,
                email,
                display_name,
                global_role,
                created_at,
                is_active,
                badge_color,
                bio,
                avatar_file_id`,
        [
    data.username !== undefined,
    data.username,
    data.display_name !== undefined,
    data.display_name,
    data.bio !== undefined,
    data.bio,
    data.badge_color !== undefined,
    data.badge_color,
    id
]
    );

    return result.rows[0] ?? null;
}