
import { pool } from '@/config/database';

export interface UserData {
    id: string;
    username: string;
    email: string;
    display_name: string | null;
    is_active: boolean;
    global_role: 'USER' | 'ADMIN';
    created_at: Date;
    updated_at: Date;
}

export interface Users {
    users: UserData[];
    total: number;
}

export interface UserRetrievalResult {
    message: string;
    user : UserData | null;
}

export async function getAllUsers(page: number, limit: number): Promise<Users> {
    const users = await pool.query<UserData>(`
        SELECT id, username, email, display_name, is_active,
               global_role, created_at, updated_at
        FROM users
        ORDER BY created_at DESC
        OFFSET $1 LIMIT $2
    `, [(page - 1) * limit, limit]);

    const count = await pool.query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM users`
    );

    return {
        users: users.rows,
        total: Number(count.rows[0].count)
    };
}

export async function getUserById(userId: string): Promise<UserData | null> {

    const user = await pool.query<UserData>(`
        SELECT id, username, email, display_name, is_active,
               global_role, created_at, updated_at
        FROM users
        WHERE id = $1
    `, [userId]);

    if (user.rows.length === 0) {
        return null;
    }

    return user.rows[0];
}