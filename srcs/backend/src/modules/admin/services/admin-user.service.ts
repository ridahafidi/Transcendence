import {getAllUsers, getUserById, updateAdminUser, updateUserAccess, enableUser} from '@/modules/admin/repositories/admin-user.repository';
import type {UserData, Users, UserRetrievalResult, UpdateAdminUserInput} from '@/modules/admin/repositories/admin-user.repository';
import {registerUser} from '@/modules/auth/services/registration.service';
import { databaseIdSchema } from '@repo/contracts';
import type {CreatedUser, GlobalRole} from '@/modules/auth/repositories/user.repository';
import { AppError } from '@/errors/app-error';

export async function getAllUsersService(page: number, limit: number): Promise<Users> {
    const defaultPage = 1;
    const defaultLimit = 20;
    const maxLimit = 100;

    if (!Number.isInteger(page) || page <= 0) {
        page = defaultPage;
    }

    if (!Number.isInteger(limit) || limit <= 0) {
        limit = defaultLimit;
    }

    if (limit > maxLimit) {
        limit = maxLimit;
    }

    return await getAllUsers(page, limit);
}

export async function getUserByIdService(userId: string): Promise<UserRetrievalResult> {
    const user = await getUserById(userId);

    if (!user) {
        throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }

    return {
        message: 'User retrieved successfully.',
        user : user
    };
}

function parseRole(value: unknown): GlobalRole {
    if (value !== 'USER' && value !== 'ADMIN') {
        throw new AppError('Role must be USER or ADMIN.', 400, 'INVALID_ROLE');
    }
    return value;
}

export async function createAdminUserService(input: {
    username: string;
    email: string;
    password: string;
    globalRole?: unknown;
}): Promise<CreatedUser> {
    const { globalRole = 'USER', ...credentials } = input;
    return registerUser(credentials, parseRole(globalRole));
}

export async function updateAdminUserService(input: UpdateAdminUserInput) {
    const { id, ...updates } = input;

    if (Object.values(updates).every(value => value === undefined)) {
    throw new AppError('At least one field must be provided.', 400, 'NO_FIELDS_PROVIDED');
}

    
    const existingUser = await getUserById(input.id);

    if (!existingUser) {
      throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
    }
    
    if (updates.username !== undefined) {
        updates.username = updates.username.trim();

        if (!updates.username) {
            throw new AppError('Username cannot be empty.', 400, 'USERNAME_EMPTY');
        }
    }

    if (updates.email !== undefined) {
        updates.email = updates.email.trim().toLowerCase();

        if (!updates.email) {
            throw new AppError('Email cannot be empty.', 400, 'EMAIL_EMPTY');
        }
    }

    try {
        const updatedUser = await updateAdminUser({
            id,
            ...updates
        });

        if (!updatedUser) {
            throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
        }

        return updatedUser;
    } catch (error) {
        if (
            typeof error === 'object' &&
            error !== null &&
            'code' in error &&
            typeof error.code === 'string' &&
            error.code === '23505'
        ) {
            throw new AppError(
                'Username or email already exists.',
                409,
                'USERNAME_ALREADY_EXISTS'
            );
        }
        throw error;
    }
}

function parseUserId(id: unknown): string {
    const result = databaseIdSchema.safeParse(id);
    if (!result.success) {
        throw new AppError('Invalid user ID.', 400, 'INVALID_USER_ID');
    }
    return result.data;
}

export async function updateUserRoleService(id: unknown, adminId: string, role: unknown) {
    const userId = parseUserId(id);
    if (userId === adminId) {
        throw new AppError('Cannot change your own role.', 403, 'CANNOT_CHANGE_OWN_ROLE');
    }
    return updateUserAccess(userId, adminId, { global_role: parseRole(role) });
}

export async function deactivateUserService(id: string, adminId: string): Promise<void> {
    const userId = parseUserId(id);
    if (userId === adminId) {
        throw new AppError('Cannot deactivate yourself.', 403, 'CANNOT_DEACTIVATE_SELF');
    }
    await updateUserAccess(userId, adminId, { is_active: false });
}

export async function enableUserService(userId: string): Promise<UserData> {
    const enabledUser = await enableUser(userId);

    if (!enabledUser) {
        throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
    }

    return enabledUser;
}