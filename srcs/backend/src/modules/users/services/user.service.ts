import {
    findPublicUserByUsername,
    findUserById,
    updateUserProfile
} from '@/modules/users/repositories/user.repository';
import type { UpdateUserProfileData, UserProfile } from '@/modules/users/repositories/user.repository';
import type { PublicUserProfile } from '@/modules/users/repositories/user.repository';
import { AppError } from '@/errors/app-error';

export async function getUserProfile(username: string): Promise<PublicUserProfile | null> {
    return findPublicUserByUsername(username);
}

export async function getCurrentUser(userId: string): Promise<UserProfile | null> {
    const user = await findUserById(userId);

    if (!user || !user.is_active) {
        return null;
    }

    return user;
}

export async function updateCurrentUser(userId: string, data: UpdateUserProfileData): Promise<UserProfile | null> {
    const user = await findUserById(userId);

    if (!user || !user.is_active) {
        return null;
    }

    if (Object.keys(data).length === 0) {
        throw new AppError(
            'At least one profile field must be provided.',
            400,
            'NO_FIELDS_PROVIDED'
        );
    }

    const normalizedData: UpdateUserProfileData = { ...data };

    if (normalizedData.bio !== undefined) {
        normalizedData.bio =
            normalizedData.bio === null || normalizedData.bio.trim() === ''
                ? null
                : normalizedData.bio.trim();
    }

    if (normalizedData.display_name !== undefined) {
        normalizedData.display_name =
            normalizedData.display_name === null || normalizedData.display_name.trim() === ''
                ? null
                : normalizedData.display_name.trim();
    }

    const updatedUser = await updateUserProfile(userId, normalizedData);

    return updatedUser;
}