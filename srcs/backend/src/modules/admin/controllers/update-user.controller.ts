
import type { NextFunction, Request, Response } from 'express';
import { updateAdminUserService } from '@/modules/admin/services/admin-user.service';
import type { UpdateAdminUserInput } from '@/modules/admin/repositories/admin-user.repository'

export async function updateAdminUserController(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        const userId = req.params.id;
        const { username, email } = req.body;

        if (!userId) {
            res.status(400).json({ message: 'User ID is required.' });
            return;
        }

        if (typeof userId !== 'string') {
            res.status(400).json({ message: 'User ID must be a string.' });
            return;
        }

        if (
            (username !== undefined && typeof username !== 'string') ||
            (email !== undefined && typeof email !== 'string')
        ) {
            res.status(400).json({ message: 'Username and email must be strings.' });
            return;
        }

        const updateData: UpdateAdminUserInput = {
            id: userId,
            username: username?.trim(),
            email: email?.trim(),
        };

        const updatedUser = await updateAdminUserService(updateData);

        if (!updatedUser) {
            res.status(404).json({ message: 'User not found.' });
            return;
        }

        res.status(200).json({
            message: 'User updated successfully.',
            user: updatedUser
        });
    } catch (error) {
        next(error);
    }
}