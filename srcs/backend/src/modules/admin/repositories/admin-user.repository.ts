import type { PoolClient } from 'pg';
import { pool } from '@/config/database';
import { findUserByUsernameOrEmail, createUser, type CreateUserInput } from '@/modules/auth/repositories/user.repository';
import { AppError } from '@/errors/app-error';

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

export interface UpdateAdminUserInput {
    id: string;
    username?: string;
    email?: string;
    display_name?: string | null;
    is_active?: boolean;
    global_role?: 'USER' | 'ADMIN';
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

export async function registerUser(input: CreateUserInput): Promise<UserData> {
    const existingUser = await findUserByUsernameOrEmail(input.username, input.email);
    if (existingUser) {
        throw new AppError('Username or email already exists', 409, 'USERNAME_ALREADY_EXISTS');
    }

    const createdUser = await createUser(input);

    return {
        id: createdUser.id,
        username: createdUser.username,
        email: createdUser.email,
        display_name: createdUser.display_name,
        is_active: true,
        global_role: createdUser.global_role as 'USER' | 'ADMIN',
        created_at: createdUser.created_at,
        updated_at: new Date()
    };
}

export async function updateAdminUser(input: UpdateAdminUserInput, client?: PoolClient): Promise<UserData | null> {

    const fieldsToUpdate: string[] = [];
    const values: (string | boolean | null)[] = [];
    let index = 1;

    if (input.username !== undefined) {
        fieldsToUpdate.push(`username = $${index++}`);
        values.push(input.username);
    }

    if (input.email !== undefined) {
        fieldsToUpdate.push(`email = $${index++}`);
        values.push(input.email);
    }

    if (input.display_name !== undefined) {
        fieldsToUpdate.push(`display_name = $${index++}`);
        values.push(input.display_name);
    }

    if (input.is_active !== undefined) {
        fieldsToUpdate.push(`is_active = $${index++}`);
        values.push(input.is_active);
    }

    if (input.global_role !== undefined && input.global_role !== null) {
        fieldsToUpdate.push(`global_role = $${index++}`);
        values.push(input.global_role);
    }

    if (fieldsToUpdate.length === 0) {
        return null; // No fields to update
    }

    values.push(input.id); // Add the user ID as the last parameter

    const query = `
        UPDATE users
        SET ${fieldsToUpdate.join(', ')}, updated_at = NOW()
        WHERE id = $${index}
        RETURNING id, username, email, display_name, is_active, global_role, created_at, updated_at
    `;

    const result = await (client ?? pool).query<UserData>(query, values);

    if (result.rows.length === 0) {
        return null; // User not found
    }

    return result.rows[0];
}

export async function updateUserAccess(
    id: string,
    adminId: string,
    change: { global_role: UserData['global_role'] } | { is_active: false }
): Promise<UserData> {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        // Lock both accounts in a stable order. The acting admin must remain active
        // even when two admins try to demote or deactivate each other concurrently.
        const accounts = await client.query<Pick<UserData, 'id' | 'global_role' | 'is_active'>>(
            'SELECT id, global_role, is_active FROM users WHERE id IN ($1, $2) ORDER BY id FOR UPDATE',
            [adminId, id]
        );
        const actor = accounts.rows.find(user => user.id === adminId);
        if (!actor?.is_active || actor.global_role !== 'ADMIN' || id === adminId) {
            throw new AppError('Cannot change account access.', 403, 'ACCESS_DENIED');
        }
        const user = await updateAdminUser({ id, ...change }, client);
        if (!user) {
            throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
        }
        await client.query('COMMIT');
        return user;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

export async function enableUser(userId: string): Promise<UserData | null> {
    const result = await pool.query<UserData>(`
        UPDATE users
        SET is_active = TRUE, updated_at = NOW()
        WHERE id = $1
        RETURNING id, username, email, display_name, is_active, global_role, created_at, updated_at
    `, [userId]);

    return result.rows[0] ?? null;
}
