import type {Request, Response, NextFunction} from 'express';
import {getCurrentUser} from '@/modules/users/services/user.service';
export async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {

        if(!req.user || !req.user.id) {
            res.status(401).json({ message: 'Authentication required.' });
            return;
        }
        const userData = await getCurrentUser(req.user.id);
        if (!userData) {
            res.status(401).json({ message: 'Authentication required.' });
            return;
        }
        if (userData.global_role !== 'ADMIN') {
            res.status(403).json({ message: 'Admin privileges required.' });
            return;
        }
        next();
    } catch (error) {
        next(error);
    }
}