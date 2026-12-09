import type { Request, Response, NextFunction } from 'express';
import { AppError } from './app-error.ts';

export function handleError(err: unknown, req: Request, res: Response, next: NextFunction) {
    if (err instanceof Error) {
        switch (err.message) {
            case 'PASSWORD_COMPROMISED':
                res.status(400).json({
                    message: 'Password is compromised. Please choose another password.'
                });
                return;

            case 'NO_FIELDS_TO_UPDATE':
                res.status(400).json({
                    message: 'At least one field must be provided.'
                });
                return;

            case 'INVALID_USERNAME':
                res.status(400).json({
                    message: 'Username cannot be empty.'
                });
                return;

            case 'INVALID_EMAIL':
                res.status(400).json({
                    message: 'Email cannot be empty.'
                });
                return;

            case 'USERNAME_OR_EMAIL_ALREADY_EXISTS':
                res.status(409).json({
                    message: 'Username or email already exists.'
                });
                return;
        }
    }

    const statusCode = err instanceof AppError ? err.statusCode : 500;
    const message = err instanceof AppError ? err.message : 'Internal Server Error';

    if (statusCode === 500) {
        console.error('Internal Server Error:', err);
    }

    res.status(statusCode).json({ message });
}
