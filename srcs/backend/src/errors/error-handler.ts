import { AppError } from '@/errors/app-error';

interface ErrorResponse {
    headersSent: boolean;
    status(statusCode: number): ErrorResponse;
    json(body: { error: { code: string; message: string } }): unknown;
}

type Next = (error?: unknown) => void;

export function errorHandler(
    error: unknown,
    _req: unknown,
    res: ErrorResponse,
    next: Next
): void {
    if (res.headersSent) {
        next(error);
        return;
    }

    const appError = error instanceof AppError ? error : undefined;

    if (!appError || appError.statusCode >= 500) {
        console.error('Internal Server Error:', error);
    }

    res.status(appError?.statusCode ?? 500).json({
        error: {
            code: appError?.code ?? 'INTERNAL_SERVER_ERROR',
            message: appError?.message ?? 'Internal Server Error'
        }
    });
}
