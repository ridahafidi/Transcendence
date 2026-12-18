import type { Request, Response, NextFunction } from 'express';
import { enableUserService } from '@/modules/admin/services/admin-user.service';

export async function enableAdminUserController(req: Request, res: Response, next: NextFunction): Promise<void> {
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

        const user = await enableUserService(userId);

        res.status(200).json({
            message: 'User enabled successfully.',
            user
        });
    } catch (error) {
        next(error);
    }
}
