import type { Request, Response, NextFunction } from 'express';
import { AppError } from './app-error.ts';

export function handleError(
    err: unknown,
    _req: Request,
    res: Response,
    _next: NextFunction
): void {
    if (err instanceof AppError) {
        if (err.code) {
            res.status(err.statusCode).json({
                error: {
                    code: err.code,
                    message: err.message
                }
            });
            return;
        }
    }

    const statusCode = err instanceof AppError ? err.statusCode : 500;
    const message = err instanceof AppError ? err.message : 'Internal Server Error';

    if (statusCode === 500) {
        console.error('Internal Server Error:', err);
    }

        res.status(err.statusCode).json({
            message: err.message
        });
        return;
    }

    console.error('Internal Server Error:', err);

    res.status(500).json({
        message: 'Internal Server Error'
    });
}
