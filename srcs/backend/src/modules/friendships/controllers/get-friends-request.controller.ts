import type { NextFunction, Request, Response } from 'express';
import { getUserFriends } from '@/modules/friendships/services/friendship.service';

export async function getFriendsController(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        const userId = req.user?.id;

        if (!userId) {
            res.status(401).json({ message: 'Authentication required.' });
            return;
        }

        const friends = await getUserFriends(userId);
        res.status(200).json({ friends });
    } catch (error) {
        next(error);
    }
}
