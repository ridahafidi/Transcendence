import 'dotenv/config';
import { mkdir, writeFile, readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileUploadSchema } from '@/modules/files/schemas/storage.schema';
import {
    supportedExtensionSchema,
    generalFileReadSchema,
} from '@repo/contracts';
import { AppError } from '@/errors/app-error';

export type StorageArea = 'avatar' | 'file';

const STORAGE_PATHS: Record<StorageArea, string> = {
    avatar: process.env.AVATAR_STORAGE_PATH ?? process.env.LOCAL_STORAGE_PATH ?? '',
    file: process.env.FILE_STORAGE_PATH ?? ''
};

for (const [area, storagePath] of Object.entries(STORAGE_PATHS)) {
    if (!storagePath) {
        throw new Error(`${area.toUpperCase()}_STORAGE_PATH is not defined.`);
    }
}

export function getStoragePath(area: StorageArea): string {
    return STORAGE_PATHS[area];
}

export async function ensureStorageDirectory(area: StorageArea = 'file'): Promise<void> {
    await mkdir(getStoragePath(area), { recursive: true });
}

export async function saveFile(
    buffer: Buffer,
    extension: string,
    area: StorageArea = 'file'
): Promise<string> {
    const extensionResult = supportedExtensionSchema.safeParse(extension.toLowerCase());

    if (!extensionResult.success) {
        throw new AppError(
            'Invalid file extension.',
            400,
            'INVALID_FILE_EXTENSION'
        );
    }

    const bufferResult = fileUploadSchema.safeParse({ buffer });

    if (!bufferResult.success) {
        throw new AppError(
            'Invalid file content.',
            400,
            'INVALID_FILE_CONTENT'
        );
    }

    const newFileName = `${randomUUID()}.${extensionResult.data}`;

    await ensureStorageDirectory(area);

    const filePath = join(getStoragePath(area), newFileName);
    await writeFile(filePath, buffer, { flag: 'wx' });

    return newFileName;
}

export async function readTheFile(fileName: string, area: StorageArea = 'file'): Promise<Buffer> {
    const fileNameResult = generalFileReadSchema.safeParse({ fileName });

    if (!fileNameResult.success) {
        throw new AppError(
            'Invalid file name.',
            400,
            'INVALID_FILE_NAME'
        );
    }

    const filePath = join(getStoragePath(area), fileNameResult.data.fileName);

    return await readFile(filePath);
}

export async function deleteFile(fileName: string, area: StorageArea = 'file'): Promise<void> {
    const fileNameResult = generalFileReadSchema.safeParse({ fileName });

    if (!fileNameResult.success) {
        throw new AppError(
            'Invalid file name.',
            400,
            'INVALID_FILE_NAME'
        );
    }

    const filePath = join(getStoragePath(area), fileNameResult.data.fileName);

    await unlink(filePath);
}

export function saveAvatarFile(buffer: Buffer, extension: string): Promise<string> {
    return saveFile(buffer, extension, 'avatar');
}

export function readAvatarFile(fileName: string): Promise<Buffer> {
    return readTheFile(fileName, 'avatar');
}

export function deleteAvatarFile(fileName: string): Promise<void> {
    return deleteFile(fileName, 'avatar');
}
