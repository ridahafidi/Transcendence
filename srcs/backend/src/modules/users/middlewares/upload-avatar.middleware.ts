
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import {
    ensureStorageDirectory,
    getStoragePath
} from '@/modules/files/services/local-storage.service';

const storage = multer.diskStorage({
    destination: (_req, _file, callback) => {
        ensureStorageDirectory('avatar')
            .then(() => callback(null, getStoragePath('avatar')))
            .catch((error: Error) => callback(error, ''));
    },
    filename: (_req, file, callback) => {
        callback(null, `${randomUUID()}${extname(file.originalname).toLowerCase()}`);
    }
});

const upload = multer({
    storage,
    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1
    },
    fileFilter: (_req, file, callback) => {
        const allowedTypes = ['image/png', 'image/jpeg'];

        if (!allowedTypes.includes(file.mimetype)) {
            callback(new Error('Only PNG, JPG, and JPEG images are allowed.'));
            return;
        }

        callback(null, true);
    }
});

export const uploadAvatarMiddleware = upload.single('avatar');
