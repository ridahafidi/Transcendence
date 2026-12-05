import type { NextFunction, Request, Response } from 'express';
import { cancelFriendRequest } from '@/modules/friendships/services/friendship.service';


export async function cancelFriendRequestController(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        const userId = req.user?.id;
        const { friendshipId } = req.body;

        if (!userId) {
            res.status(401).json({ message: 'Authentication required.' });
            return;
        }

        if (!friendshipId) {
            res.status(400).json({ message: 'Friendship ID is required.' });
            return;
        }

        await cancelFriendRequest(friendshipId, userId);
        res.status(200).json({ message: 'Friend request canceled successfully.' });
    } catch (error) {
        next(error);
    }
}

