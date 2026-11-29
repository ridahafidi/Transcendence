import type { Request, Response } from 'express';
import { updateCurrentUser } from '@/modules/users/services/user.service';
import type { ProfileUpdateInput } from '@repo/shared';
import type { UpdateUserProfileData } from '@/modules/users/repositories/user.repository';


export async function updateMe(req: Request, res: Response): Promise<void> {
    try {
        const userId = req.user?.id;
        
        if (!userId) {
            res.status(401).json({ message: 'Authentication required.' });
            return;
        }
        const input: ProfileUpdateInput = req.body;
        
        const data: UpdateUserProfileData = {
            ...(input.username !== undefined && { username: input.username }),
            ...(input.displayName !== undefined && { display_name: input.displayName }),
            ...(input.bio !== undefined && { bio: input.bio }),
            ...(input.badgeColor !== undefined && { badge_color: input.badgeColor })
        };  

        const updatedUser = await updateCurrentUser(userId, data);

        if (!updatedUser) {
            res.status(404).json({ message: 'User not found or inactive.' });
            return;
        }

        res.status(200).json({
            id: updatedUser.id,
            username: updatedUser.username,
            email: updatedUser.email,
            displayName: updatedUser.display_name,
            globalRole: updatedUser.global_role,
            createdAt: updatedUser.created_at,
            badgeColor: updatedUser.badge_color,
            bio: updatedUser.bio,
            avatarFileId: updatedUser.avatar_file_id,
            isActive: updatedUser.is_active
        });
        
    } catch (error) {
        if (
            error instanceof Error &&
            error.message === 'At least one profile field must be provided.'
        ) {
            res.status(400).json({ message: error.message });
            return;
        }

        if (
            typeof error === 'object' &&
            error !== null &&
            'code' in error &&
            error.code === '23505'
        ) {
            res.status(409).json({ message: 'Username already exists.' });
            return;
        }

        console.error('Update current user error:', error);
        res.status(500).json({ message: 'Internal server error.' });
    }
}