import type { Request, Response, NextFunction } from 'express';
import { getUserProfile } from '@/modules/users/services/user.service';

export async function getUserProfileByUsername(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const username = req.params.username;

        if (typeof username !== 'string') {
            res.status(400).json({ message: 'A single username is required.' });
            return;
        }

        const user = await getUserProfile(username);

        if (!user) {
            res.status(404).json({ message: 'User not found.' });
            return;
        }

        res.status(200).json({
            id: user.id,
            username: user.username,
            displayName: user.display_name,
            globalRole: user.global_role,
            createdAt: user.created_at,
            badgeColor: user.badge_color,
            bio: user.bio,
            avatarFileId: user.avatar_file_id
        });
    } catch (error) {
        next(error);
    }
}
