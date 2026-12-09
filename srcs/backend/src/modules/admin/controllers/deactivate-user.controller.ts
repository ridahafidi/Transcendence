import type { Request, Response, NextFunction } from 'express';
import { deactivateUserService } from '@/modules/admin/services/admin-user.service';

export async function deactivateAdminUserController(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        const userId = req.params.id;
        const adminId = req.user?.id;

        if (!userId) {
            res.status(400).json({ message: 'User ID is required.' });
            return;
        }

        if (typeof userId !== 'string') {
            res.status(400).json({ message: 'User ID must be a string.' });
            return;
        }

        if (!adminId) {
            res.status(400).json({ message: 'Admin ID is required.' });
            return;
        }
        if (typeof adminId !== 'string') {
            res.status(401).json({ message: 'Admin ID must be a string.' });
            return;
        }

        const result = await deactivateUserService(userId, adminId);

        if (result === null) {
            res.status(404).json({ message: 'User not found.' });
            return;
        }

        res.status(200).json({ message: 'User deactivated successfully.' });
    } catch (error) {
        next(error);
    }
}