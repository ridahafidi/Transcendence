import type { Request, Response, NextFunction } from 'express';
import {
    uploadAvatar as uploadAvatarService,
    getAvatar as getAvatarService,
    deleteAvatar as deleteAvatarService
} from '@/modules/files/services/file.service';
import { deleteFile } from '@/modules/files/services/local-storage.service';

export async function uploadAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        if (!req.user) {
            res.status(401).json({ message: 'Unauthorized.' });
            return;
        }

        if (!req.file) {
            res.status(400).json({ message: 'Avatar file is required.' });
            return;
        }

        const avatar = await uploadAvatarService(req.user.id, req.file.filename);

        await deleteFile(req.file.filename);

        res.status(201).json({
            message: 'Avatar uploaded successfully.',
            avatar
        });
    } catch (error) {
        if (req.file) {
            try {
                await deleteFile(req.file.filename);
            } catch {
                // Preserve the original error.
            }
        }

        next(error);
    }
}

export async function getAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        if (!req.user) {
            res.status(401).json({ message: 'Unauthorized.' });
            return;
        }

        const avatar = await getAvatarService(req.user.id);

        if (!avatar) {
            res.status(404).json({ message: 'Avatar not found.' });
            return;
        }

        res.setHeader('Content-Type', avatar.contentType);
        res.setHeader('Cache-Control', 'private, no-store');
        res.status(200).send(avatar.buffer);
    } catch (error) {
        next(error);
    }
}


export async function deleteAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        if (!req.user) {
            res.status(401).json({ message: 'Unauthorized.' });
            return;
        }

        const deleted = await deleteAvatarService(req.user.id);

        if (!deleted) {
            res.status(404).json({ message: 'Avatar not found.' });
            return;
        }

        res.status(200).json({
            message: 'Avatar deleted successfully.'
        });
    } catch (error) {
        next(error);
    }
}