import { basename } from 'node:path';
import { pool } from '@/config/database';
import { ForbiddenError, NotFoundError } from '@/errors/http-errors';
import { logActivity } from '@/modules/analytics/services/activity.service';

import {
    type CreateFileData,
    type FileRecord,
    createFile,
} from '@/modules/files/repositories/file.repository';

import {
    deleteAccessibleFile,
    findAccessibleFile,
    isWorkspaceMember,
    listFiles as listFileRecords,
    type ListFilesOptions,
} from '@/modules/files/repositories/general-file.repository';

import {
    deleteFile as deleteStoredFile,
    readTheFile,
    saveFile,
} from '@/modules/files/services/local-storage.service';

import { validateFile } from '@/modules/files/services/file-validation.service';
import { fileContentValidation } from '@/modules/files/services/file-content-validation.service';

import type { InputFileValidation } from '@/modules/files/types/file-validation.types';

export const MAX_GENERAL_FILE_SIZE = 10 * 1024 * 1024;

export interface GeneralFileRecord {
    id: string;
    ownerId: string;
    workspaceId: string | null;
    name: string;
    mimeType: string;
    sizeBytes: string;
    visibility: 'PRIVATE' | 'WORKSPACE';
    createdAt: string;
}

function toGeneralFileRecord(file: FileRecord): GeneralFileRecord {
    return {
        id: file.id,
        ownerId: file.owner_id,
        workspaceId: file.workspace_id,
        name: file.original_name,
        mimeType: file.mime_type,
        sizeBytes: file.size_bytes,
        visibility: file.visibility,
        createdAt: file.created_at,
    };
}

function safeOriginalName(originalName: string): string {
    const name = basename(originalName.replaceAll('\\', '/'))
        .replace(/[\u0000-\u001f\u007f]/g, '')
        .trim()
        .slice(0, 255);

    return name || 'unnamed-file';
}

export async function uploadGeneralFile(
    userId: string,
    input: {
        buffer: Buffer;
        originalName: string;
        mimeType: string;
        workspaceId?: string;
    },
): Promise<GeneralFileRecord> {
    const originalName = safeOriginalName(input.originalName);

    const validationInput: InputFileValidation = {
        originalFileName: originalName,
        MIMEType: input.mimeType,
        FileBuffer: input.buffer,
        FileSize: input.buffer.length,
    };

    // Stage 1: validate metadata, size, extension and MIME type.
    const validatedFile = validateFile(validationInput);

    // Stage 2: validate the actual file content.
    fileContentValidation(validationInput);

    const client = await pool.connect();
    let storedName: string | null = null;
    let transactionStarted = false;

    try {
        await client.query('BEGIN');
        transactionStarted = true;

        if (
            input.workspaceId &&
            !(await isWorkspaceMember(client, input.workspaceId, userId))
        ) {
            throw new ForbiddenError(
                'You must be a workspace member to upload files there.',
                'WORKSPACE_ACCESS_DENIED',
            );
        }

        storedName = await saveFile(
            input.buffer,
            validatedFile.extension,
        );

        const fileData: CreateFileData = {
            owner_id: userId,
            workspace_id: input.workspaceId ?? null,
            original_name: originalName,
            stored_name: storedName,
            mime_type: validatedFile.MIMEType,
            size_bytes: input.buffer.length.toString(),
            storage_path: `/uploads/files/${storedName}`,
            visibility: input.workspaceId ? 'WORKSPACE' : 'PRIVATE',
        };

        const createdFile = await createFile(client, fileData);

        if (!createdFile) {
            throw new Error('Failed to create file record.');
        }

        await client.query('COMMIT');
        transactionStarted = false;

        await logActivity({
            userId,
            workspaceId: input.workspaceId ?? null,
            action: 'file.uploaded',
            entityType: 'file',
            entityId: createdFile.id,
            metadata: {
                mimeType: createdFile.mime_type,
                sizeBytes: createdFile.size_bytes,
                visibility: createdFile.visibility,
            },
        });

        return toGeneralFileRecord(createdFile);
    } catch (error) {
        if (transactionStarted) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                console.error(
                    'File upload transaction rollback failed:',
                    rollbackError,
                );
            }
        }

        if (storedName) {
            try {
                await deleteStoredFile(storedName);
            } catch (cleanupError) {
                console.error(
                    'Failed to remove uploaded file after database error:',
                    cleanupError,
                );
            }
        }

        throw error;
    } finally {
        client.release();
    }
}

export async function listGeneralFiles(
    userId: string,
    options: ListFilesOptions,
): Promise<{ files: GeneralFileRecord[]; total: number }> {
    const client = await pool.connect();

    try {
        if (
            options.workspaceId &&
            !(await isWorkspaceMember(client, options.workspaceId, userId))
        ) {
            throw new ForbiddenError(
                'You must be a workspace member to view its files.',
                'WORKSPACE_ACCESS_DENIED',
            );
        }

        const result = await listFileRecords(client, userId, options);

        return {
            files: result.files.map(toGeneralFileRecord),
            total: result.total,
        };
    } finally {
        client.release();
    }
}

export async function getGeneralFile(
    userId: string,
    fileId: string,
): Promise<{ file: GeneralFileRecord; buffer: Buffer }> {
    const client = await pool.connect();
    let file: FileRecord | null;

    try {
        file = await findAccessibleFile(client, fileId, userId);
    } finally {
        client.release();
    }

    if (!file) {
        throw new NotFoundError('File not found.', 'FILE_NOT_FOUND');
    }

    return {
        file: toGeneralFileRecord(file),
        buffer: await readTheFile(file.stored_name),
    };
}

export async function deleteGeneralFile(
    userId: string,
    fileId: string,
): Promise<void> {
    const client = await pool.connect();
    let deletedFile: FileRecord | null = null;
    let transactionStarted = false;

    try {
        await client.query('BEGIN');
        transactionStarted = true;

        const accessibleFile = await findAccessibleFile(client, fileId, userId);

        if (!accessibleFile) {
            throw new NotFoundError('File not found.', 'FILE_NOT_FOUND');
        }

        if (!accessibleFile.can_delete) {
            throw new ForbiddenError(
                'Only the uploader or a workspace owner/moderator can delete this file.',
                'FILE_DELETE_DENIED',
            );
        }

        deletedFile = await deleteAccessibleFile(client, fileId, userId);

        if (!deletedFile) {
            throw new NotFoundError('File not found.', 'FILE_NOT_FOUND');
        }

        await client.query('COMMIT');
        transactionStarted = false;
    } catch (error) {
        if (transactionStarted) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                console.error(
                    'File deletion transaction rollback failed:',
                    rollbackError,
                );
            }
        }

        throw error;
    } finally {
        client.release();
    }

    if (!deletedFile) {
        throw new NotFoundError('File not found.', 'FILE_NOT_FOUND');
    }

    await deleteStoredFile(deletedFile.stored_name);

    await logActivity({
        userId,
        workspaceId: deletedFile.workspace_id,
        action: 'file.deleted',
        entityType: 'file',
        entityId: deletedFile.id,
        metadata: { visibility: deletedFile.visibility },
    });
}
