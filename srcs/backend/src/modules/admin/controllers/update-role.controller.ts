import type { NextFunction, Request, Response } from 'express';
import { updateUserRoleService } from '@/modules/admin/services/admin-user.service';

export async function updateUserRoleController(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        const user = await updateUserRoleService(req.params.id, req.user!.id, req.body?.globalRole);
        res.status(200).json({ message: 'User role updated successfully.', user });
    } catch (error) {
        next(error);
    }
}
