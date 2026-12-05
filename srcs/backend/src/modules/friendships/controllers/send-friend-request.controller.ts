import type { Request, Response, NextFunction} from 'express';
import { sendFriendRequest } from '@/modules/friendships/services/friendship.service';
import type { CreateFriendshipData } from '@/modules/friendships/repositories/friendship.repository';

export async function sendFriendRequestController(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        const senderId = req.user?.id;
        const { receiverId } = req.body;

        if (!senderId) {
            res.status(401).json({ message: 'Authentication required.' });
            return;
        }

        if (!receiverId) {
            res.status(400).json({ message: 'Receiver ID is required.' });
            return;
        }

        const friendshipData: CreateFriendshipData = {
            requesterId: senderId,
            adresseId: receiverId
        };

        const friendship = await sendFriendRequest(friendshipData);

        if (!friendship) {
            res.status(500).json({ message: 'Failed to process friend request.' });
            return;
        }

        if (friendship.status === 'ACCEPTED') {
            res.status(200).json({
                message: 'Friend request auto-accepted.',
                friendship
            });
            return;
        }

        res.status(201).json({
            message: 'Friend request sent successfully.',
            friendship
        });

    } catch (error) {
        next(error);
    }
}