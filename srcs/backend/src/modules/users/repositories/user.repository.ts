import { pool } from '@/config/database';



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