import type { Request, Response, NextFunction } from 'express';
import {getUserByIdService} from '@/modules/admin/services/admin-user.service';

export async function getUserbyIdController(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        const userId = req.params.id;

        if (!userId) {
            res.status(400).json({ message: 'User ID is required.' });
            return;
        }
        
        if (typeof userId !== 'string') {
            res.status(400).json({ message: 'User ID must be a string.' });
            return;
        }
       
        const user = await getUserByIdService(userId);

        if (!user) {
            res.status(404).json({ message: 'User not found.' });
            return;
        }

        res.status(200).json( user );
    }catch (error) {
        next(error);
    }
}