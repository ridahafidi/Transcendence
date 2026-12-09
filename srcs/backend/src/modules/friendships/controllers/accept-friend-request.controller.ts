import type { NextFunction, Request, Response } from 'express';
import { acceptFriendRequest } from '@/modules/friendships/services/friendship.service';


export async function acceptFriendRequestController(req: Request, res: Response, next: NextFunction ): Promise<void> {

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

        const friendship = await acceptFriendRequest(friendshipId, userId);

        if (!friendship) {
            res.status(404).json({ message: 'Friend request not found or cannot be accepted.' });
            return;
        }

        res.status(200).json({
            message: 'Friend request accepted successfully.',
            friendship
        });
    } catch (error) {
        next(error);
    }

}
