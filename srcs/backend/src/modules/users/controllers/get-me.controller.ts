import type { Request, Response } from 'express';
import { getCurrentUser } from '@/modules/users/services/user.service';

export async function getMe(req: Request, res: Response): Promise<void> {
    try{
        const userId = req.user!.id;

        const user = await getCurrentUser(userId);

        if (!user) {
            res.status(401).json({ message: 'Authentication required.' });
            return;
        }

        
        res.status(200).json({
            id: user.id,
            username: user.username,
            email: user.email,
            displayName: user.display_name,
            globalRole: user.global_role,
            createdAt: user.created_at,
            badgeColor: user.badge_color,
            bio: user.bio,
            avatarFileId: user.avatar_file_id,
            isActive: user.is_active,
            hasPassword: user.password_hash !== null
        });
    } catch (error) {
        console.error('Get current user error:', error);
        res.status(500).json({ message: 'Internal server error.' });
    }
}

