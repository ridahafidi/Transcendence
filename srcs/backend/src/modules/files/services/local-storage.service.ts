import { mkdir, writeFile, readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileReadSchema, fileUploadSchema, extensionSchema } from '@repo/shared';
import { AppError } from '@repo/shared/errors/app-error';

const STORAGE_PATH: string = process.env.LOCAL_STORAGE_PATH ?? '';

if (!STORAGE_PATH) {
    throw new Error('LOCAL_STORAGE_PATH is not defined.');
}

export async function ensureStorageDirectory(): Promise<void> {
    await mkdir(STORAGE_PATH, { recursive: true });
}

export async function saveFile(buffer: Buffer, extension: string): Promise<string> {
    const extensionResult = extensionSchema.safeParse(extension);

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

    await ensureStorageDirectory();

    const filePath = join(STORAGE_PATH, newFileName);
    await writeFile(filePath, buffer, { flag: 'wx' });

    return newFileName;
}

export async function readTheFile(fileName: string): Promise<Buffer> {
    const fileNameResult = fileReadSchema.safeParse({ fileName });

    if (!fileNameResult.success) {
        throw new AppError(
            'Invalid file name.',
            400,
            'INVALID_FILE_NAME'
        );
    }

    const filePath = join(STORAGE_PATH, fileNameResult.data.fileName);

    return await readFile(filePath);
}

export async function deleteFile(fileName: string): Promise<void> {
    const fileNameResult = fileReadSchema.safeParse({ fileName });

    if (!fileNameResult.success) {
        throw new AppError(
            'Invalid file name.',
            400,
            'INVALID_FILE_NAME'
        );
    }

    const filePath = join(STORAGE_PATH, fileNameResult.data.fileName);

    await unlink(filePath);
}
