import type { Request, Response, NextFunction } from 'express';
import { getCurrentUser } from '@/modules/users/services/user.service';


export async function getPublicUserMe(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const userId = req.apiKey?.user_id;

        if (!userId) {
            res.status(401).json({
                message: 'API key authentication required.'
            });
            return;
        }

        const user = await getCurrentUser(userId);

        if (!user) {
            res.status(404).json({
            message: 'User not found.'
        });
        return;
        }

        res.status(200).json({
            id: user.id,
            username: user.username,
            displayName: user.display_name,
            bio: user.bio,
            createdAt: user.created_at
        });
    } catch (error) {
        next(error);
    }
}