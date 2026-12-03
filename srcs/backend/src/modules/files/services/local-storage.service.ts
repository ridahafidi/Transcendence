import { mkdir, writeFile, readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import {fileReadSchema, fileUploadSchema, extensionSchema} from '@repo/shared';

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
        throw extensionResult.error;
    }

    const bufferResult = fileUploadSchema.safeParse({ buffer });

    if (!bufferResult.success) {
        throw bufferResult.error;
    }

    const newFileName = `${randomUUID()}.${extensionResult.data}`;

    await ensureStorageDirectory();

    const filePath = join(STORAGE_PATH, newFileName);
    await writeFile(filePath, buffer, { flag: 'wx' });
    //{ flag: 'wx' } Create the file if it doesn't exist.  fail if a file with that name already exists.  never silently overwrite an existing file.

    return newFileName;
}

export async function readTheFile(fileName: string): Promise<Buffer> {


    const fileNameResult = fileReadSchema.safeParse({ fileName });

    if (!fileNameResult.success) {
        throw fileNameResult.error;
    }

    const filePath = join(STORAGE_PATH, fileNameResult.data.fileName);

    return await readFile(filePath);
}

export async function deleteFile(fileName: string): Promise<void> {

    const fileNameResult = fileReadSchema.safeParse({ fileName });

    if (!fileNameResult.success) {
        throw fileNameResult.error;
    }
    
    const filePath = join(STORAGE_PATH, fileNameResult.data.fileName);

    await unlink(filePath);
}