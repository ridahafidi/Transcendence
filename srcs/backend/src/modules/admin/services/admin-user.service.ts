import {getAllUsers, getUserById} from '@/modules/admin/repositories/admin-user.repository';
import type {Users, UserRetrievalResult} from '@/modules/admin/repositories/admin-user.repository';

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