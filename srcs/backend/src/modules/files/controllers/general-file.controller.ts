import type { Request, Response, NextFunction } from 'express';
import { AppError } from '@/errors/app-error';
import {
    deleteGeneralFile as deleteGeneralFileService,
    getGeneralFile as getGeneralFileService,
    listGeneralFiles as listGeneralFilesService,
    uploadGeneralFile as uploadGeneralFileService
} from '@/modules/files/services/general-file.service';

function positiveInteger(value: unknown): number | null {
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
        return null;
    }

    const parsed = Number(value);
    return Number.isSafeInteger(parsed) ? parsed : null;
}

function positiveId(value: unknown): string {
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
        throw new AppError('Invalid file ID.', 400, 'INVALID_FILE_ID');
    }
    return value;
}

function isFileScope(value: unknown): value is 'all' | 'mine' | 'workspace' {
    return value === 'all' || value === 'mine' || value === 'workspace';
}

function inlineContentType(buffer: Buffer, name: string): string | null {
    const extension = name.split('.').pop()?.toLowerCase();

    if (
        extension === 'png' &&
        buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    ) {
        return 'image/png';
    }
    if (
        (extension === 'jpg' || extension === 'jpeg') &&
        buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
    ) {
        return 'image/jpeg';
    }
    if (
        extension === 'gif' &&
        (buffer.subarray(0, 6).toString('ascii') === 'GIF87a' ||
            buffer.subarray(0, 6).toString('ascii') === 'GIF89a')
    ) {
        return 'image/gif';
    }
    if (
        extension === 'webp' &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
        return 'image/webp';
    }
    if (extension === 'pdf' && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
        return 'application/pdf';
    }

    return null;
}

function contentDisposition(name: string, disposition: 'attachment' | 'inline'): string {
    const asciiName = name
        .replace(/[^\x20-\x7e]/g, '_')
        .replace(/["\\;]/g, '_')
        .slice(0, 150) || 'download';
    const encodedName = encodeURIComponent(name).replace(/['()*]/g, (character) =>
        `%${character.charCodeAt(0).toString(16).toUpperCase()}`
    );

    return `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodedName}`;
}

export async function listGeneralFiles(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const scope = req.query.scope ?? 'all';
        if (!isFileScope(scope)) {
            throw new AppError('Invalid file scope.', 400, 'INVALID_FILE_SCOPE');
        }

        const page = req.query.page === undefined ? 1 : positiveInteger(req.query.page);
        const limit = req.query.limit === undefined ? 50 : positiveInteger(req.query.limit);
        const workspaceId = req.query.workspaceId;

        if (!page || !limit || limit > 100) {
            throw new AppError('Invalid pagination values.', 400, 'INVALID_PAGINATION');
        }
        if (
            workspaceId !== undefined &&
            (typeof workspaceId !== 'string' ||
                !/^[1-9]\d*$/.test(workspaceId) ||
                scope !== 'workspace')
        ) {
            throw new AppError('Invalid workspace ID for file filter.', 400, 'INVALID_WORKSPACE_ID');
        }

        const result = await listGeneralFilesService(req.user!.id, {
            scope,
            workspaceId: typeof workspaceId === 'string' ? workspaceId : undefined,
            limit,
            offset: (page - 1) * limit
        });

        res.status(200).json({
            data: {
                ...result,
                page,
                limit
            }
        });
    } catch (error) {
        next(error);
    }
}

export async function uploadGeneralFile(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        if (!req.file) {
            throw new AppError('A file is required.', 400, 'FILE_REQUIRED');
        }

        const workspaceId = req.body?.workspaceId;
        if (
            workspaceId !== undefined &&
            (typeof workspaceId !== 'string' || !/^[1-9]\d*$/.test(workspaceId))
        ) {
            throw new AppError('Invalid workspace ID.', 400, 'INVALID_WORKSPACE_ID');
        }

        const file = await uploadGeneralFileService(req.user!.id, {
            buffer: req.file.buffer,
            originalName: req.file.originalname,
            mimeType: req.file.mimetype,
            workspaceId
        });

        res.status(201).json({ data: file });
    } catch (error) {
        next(error);
    }
}

export async function getGeneralFileContent(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const fileId = positiveId(req.params.fileId);
        const inline = req.query.inline;
        if (inline !== undefined && inline !== 'true' && inline !== 'false') {
            throw new AppError('The inline parameter must be true or false.', 400, 'INVALID_INLINE_MODE');
        }

        const { file, buffer } = await getGeneralFileService(req.user!.id, fileId);
        const inlineType = inline === 'true' ? inlineContentType(buffer, file.name) : null;

        if (inline === 'true' && !inlineType) {
            throw new AppError('This file type cannot be previewed inline.', 415, 'INLINE_PREVIEW_UNSUPPORTED');
        }

        res.setHeader('Content-Type', inlineType ?? file.mimeType);
        res.setHeader('Content-Disposition', contentDisposition(
            file.name,
            inlineType ? 'inline' : 'attachment'
        ));
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store');
        res.status(200).send(buffer);
    } catch (error) {
        next(error);
    }
}

export async function deleteGeneralFile(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        await deleteGeneralFileService(req.user!.id, positiveId(req.params.fileId));
        res.status(204).end();
    } catch (error) {
        next(error);
    }
}
