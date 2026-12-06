import type { NextFunction, Request, Response } from 'express';
import { getIncomingFriendRequests } from '@/modules/friendships/services/friendship.service';


export async function getIncomingFriendRequestsController(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        const userId = req.user?.id;

        if (!userId) {
            res.status(401).json({ message: 'Authentication required.' });
            return;
        }

        const incomingRequests = await getIncomingFriendRequests(userId);
        res.status(200).json({ incomingRequests });
    } catch (error) {
        next(error);
    }
}