import { getAllUsersService } from '@/modules/admin/services/admin-user.service';
import type { NextFunction, Request, Response } from 'express';


export async function listUsersController(req: Request, res: Response, next: NextFunction): Promise<void> {

    try { 
        const page = req.query.page ? Number(req.query.page) : 1;
        const limit = req.query.limit ? Number(req.query.limit) : 20;
        if (isNaN(page) || page <= 0) {
            res.status(400).json({ message: 'Invalid page number. It must be a positive integer.' });
            return;
        }

        if (isNaN(limit) || limit <= 0) {
            res.status(400).json({ message: 'Invalid limit number. It must be a positive integer.' });
            return;
        }
        const users = await getAllUsersService(page, limit);

        res.status(200).json({
            message: 'Users retrieved successfully.',
            ...users
        });
    }catch (error) {
        next(error);
    }

}
