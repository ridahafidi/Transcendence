import type { NextFunction, Request, Response } from 'express';
import {createAdminUserService} from '@/modules/admin/services/admin-user.service';

export async function createAdminUserController(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        const { username, email, password, globalRole } = req.body ?? {};

        if (
            typeof username !== 'string' ||
            typeof email !== 'string' ||
            typeof password !== 'string' ||
            !username.trim() ||
            !email.trim() ||
            !password
        ) {
            res.status(400).json({ message: 'Username, email, and password are required.' });
            return;
        }

        const newUser = await createAdminUserService({ username, email, password, globalRole });

        res.status(201).json({
            message: 'User created successfully.',
            user: newUser
        });
    } catch (error) {
        next(error);
    }
}

