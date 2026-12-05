import {getAllUsers, getUserById, updateAdminUser, deactivateUser, countActiveAdmins} from '@/modules/admin/repositories/admin-user.repository';
import type {Users, UserRetrievalResult, UpdateAdminUserInput} from '@/modules/admin/repositories/admin-user.repository';
import {registerUser} from '@/modules/auth/services/registration.service';
import type {CreatedUser} from '@/modules/auth/repositories/user.repository';
import {AppError} from '@repo/shared/errors/app-error';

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
        throw new Error('User not found');
    }

    return {
        message: 'User retrieved successfully.',
        user : user
    };
}

export async function createAdminUserService(input: {
    username: string;
    email: string;
    password: string;
}): Promise<CreatedUser> {
    return await registerUser(input);
}

export async function updateAdminUserService(input: UpdateAdminUserInput) {
    const { id, ...updates } = input;

    if (Object.values(updates).every(value => value === undefined)) {
    throw new Error('NO_FIELDS_TO_UPDATE');
}

    
    const existingUser = await getUserById(input.id);

    if (!existingUser) {
        return null;
    }

    
    if (updates.username !== undefined) {
        updates.username = updates.username.trim();

        if (!updates.username) {
            throw new Error('INVALID_USERNAME');
        }
    }

    if (updates.email !== undefined) {
        updates.email = updates.email.trim().toLowerCase();

        if (!updates.email) {
            throw new Error('INVALID_EMAIL');
        }
    }

    try {
        return await updateAdminUser({
            id,
            ...updates
        });
    } catch (error) {
        if (
            typeof error === 'object' &&
            error !== null &&
            'code' in error &&
            error.code === '23505'
        ) {
            throw new Error('USERNAME_OR_EMAIL_ALREADY_EXISTS');
        }

        throw error;
    }
}

export async function deactivateUserService(userId: string, adminId: string): Promise<boolean | null> {
    const existingUser = await getUserById(userId);

    if (!existingUser) {
        return null;
    }

    if(userId === adminId) {
        throw new AppError('Cannot deactivate yourself.', 403);
    }

    if (existingUser.global_role === 'ADMIN' && existingUser.is_active) {
    const activeAdmins = await countActiveAdmins();

    if (activeAdmins <= 1) {
        throw new AppError('Cannot deactivate the last active admin.', 403);
    }
}
    return await deactivateUser(userId);
}   