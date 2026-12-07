import type { NextFunction, Request, Response } from 'express';
import { getOutgoingFriendRequests } from '@/modules/friendships/services/friendship.service';

export async function getOutgoingFriendRequestsController(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        const userId = req.user?.id;

        if (!userId) {
            res.status(401).json({ message: 'Authentication required.' });
            return;
        }

        const outgoingRequests = await getOutgoingFriendRequests(userId);
        res.status(200).json({ outgoingRequests });
    } catch (error) {
        next(error);
    }
}