import type { Request, Response } from 'express';
import { changeUserEmail } from '@/modules/users/services/user-settings.service';

export async function updateEmail(req: Request, res: Response): Promise<void> {
    const userId = req.user!.id;
    const { currentPassword, newEmail } = req.body;

    await changeUserEmail(userId, { currentPassword, newEmail });

    res.status(200).json({
        message: 'Email updated successfully',
    });
}
