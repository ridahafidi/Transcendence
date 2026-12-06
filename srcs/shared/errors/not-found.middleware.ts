import type { Request, Response, NextFunction } from 'express';
import { AppError } from './app-error.ts';

export function notFound( req: Request, res: Response, next: NextFunction) {
 
    const method = req.method;
    const url = req.originalUrl;

    if(!method || !url) {
        res.status(404).json({ message: 'Not Found' });
        return;
    }

    const message = `Cannot ${method} ${url}`;
    const error = new AppError(message, 404);
    next(error);

}