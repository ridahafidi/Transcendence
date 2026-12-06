import type { Request, Response, NextFunction } from 'express';
import { AppError } from './app-error.ts';

export function handleError(err: unknown, req: Request, res: Response, next: NextFunction) {
 
        const statusCode = err instanceof AppError ? err.statusCode : 500;
        const message = err instanceof AppError ? err.message : 'Internal Server Error';

        if(statusCode === 500) {
            console.error('Internal Server Error:', err);
        }

        res.status(statusCode).json({ message });
}