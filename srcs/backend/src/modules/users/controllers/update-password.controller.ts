import type { Request, Response } from 'express';
import { changeUserPassword } from '@/modules/users/services/user-settings.service';

export async function updatePassword(req: Request, res: Response): Promise<void> {
    const userId = req.user!.id;
    const { currentPassword, newPassword } = req.body;

    await changeUserPassword(userId, { currentPassword, newPassword });

    res.status(200).json({
        message: 'Password updated successfully',
    });
}
