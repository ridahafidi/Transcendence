import type { Request, Response, NextFunction } from 'express';
import {
    uploadAvatar as uploadAvatarService,
    getAvatar as getAvatarService,
    deleteAvatar as deleteAvatarService
} from '@/modules/files/services/file.service';
import { deleteAvatarFile } from '@/modules/files/services/local-storage.service';
import { getUserProfile } from '@/modules/users/services/user.service';

export async function uploadAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        if (!req.file) {
            res.status(400).json({ message: 'Avatar file is required.' });
            return;
        }

        const avatar = await uploadAvatarService(req.user!.id, req.file.filename);
        await deleteAvatarFile(req.file.filename);

        res.status(201).json({
            message: 'Avatar uploaded successfully.',
            avatar
        });
    } catch (error) {
        if (req.file) {
            try {
                await deleteAvatarFile(req.file.filename);
            } catch {
                // Preserve the original error.
            }
        }

        next(error);
    }
}

export async function getAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        const avatar = await getAvatarService(req.user!.id);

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

export async function getUserAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        const username = req.params.username;

        if (typeof username !== 'string') {
            res.status(400).json({ message: 'A single username is required.' });
            return;
        }

        const user = await getUserProfile(username);

        if (!user) {
            res.status(404).json({ message: 'User not found.' });
            return;
        }

        const avatar = await getAvatarService(user.id);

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
        const deleted = await deleteAvatarService(req.user!.id);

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
