import multer from 'multer';
import type { NextFunction, Request, Response } from 'express';
import { AppError } from '@/errors/app-error';
import { MAX_GENERAL_FILE_SIZE } from '@/modules/files/services/general-file.service';

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: MAX_GENERAL_FILE_SIZE,
        files: 1
    }
});

export function uploadFileMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    upload.single('file')(req, res, (error: unknown) => {
        if (!error) {
            next();
            return;
        }

        if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
            next(new AppError('File exceeds the 10 MB limit.', 413, 'FILE_TOO_LARGE'));
            return;
        }

        if (error instanceof multer.MulterError) {
            next(new AppError('Invalid file upload.', 400, 'INVALID_FILE_UPLOAD'));
            return;
        }

        next(error);
    });
}
