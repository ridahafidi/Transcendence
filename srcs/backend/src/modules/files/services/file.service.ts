import {
    deleteAvatarFile,
    readAvatarFile,
    saveAvatarFile
} from '@/modules/files/services/local-storage.service';
import {
    type FileRecord,
    type CreateFileData,
    findUserAvatarFile,
    createFile,
    updateUserAvatar,
    clearUserAvatar,
    deleteFileRecord
} from '@/modules/files/repositories/file.repository';
import { pool } from '@/config/database';
import { AppError } from '@/errors/app-error';
import { logActivity } from '@/modules/analytics/services/activity.service';

function isValidImage(buffer: Buffer, extension: string): boolean {
    if (extension === 'png') {
        return buffer.subarray(0, 8).equals(
            Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
        );
    }

    if (extension === 'jpg' || extension === 'jpeg') {
        return buffer.length >= 3 &&
            buffer[0] === 0xff &&
            buffer[1] === 0xd8 &&
            buffer[2] === 0xff;
    }

    return false;
}



export async function uploadAvatar(userId: string, UploadedFileName: string): Promise<FileRecord | null> {

    const buffer = await readAvatarFile(UploadedFileName);
    const extension = UploadedFileName.split('.').pop() ?? '';

    if (!isValidImage(buffer, extension)) {
        throw new AppError('Invalid image content.', 400);
    }

    const newStoredName = await saveAvatarFile(buffer, extension);

    let client;

    try {
        client = await pool.connect();

        await client.query('BEGIN');

        const oldAvatarFile = await findUserAvatarFile(client, userId);

        const fileData: CreateFileData = {
            owner_id: userId,
            original_name: UploadedFileName,
            stored_name: newStoredName,
            mime_type: extension === 'png' ? 'image/png' : 'image/jpeg',
            size_bytes: buffer.length.toString(),
            storage_path: `/uploads/avatars/${newStoredName}`,
        };

        const updatedAvatarFile = await createFile(client, fileData);

        if (!updatedAvatarFile) {
            throw new Error('Failed to create new avatar file record.');
        }

        const updated = await updateUserAvatar(
            client,
            userId,
            updatedAvatarFile.id
        );

        if (!updated) {
            throw new Error('Failed to update user avatar.');
        }

        await client.query('COMMIT');

        // The new avatar is committed. Old avatar cleanup must not undo it.
        if (oldAvatarFile) {
            try {
                await deleteAvatarFile(oldAvatarFile.stored_name);
                await deleteFileRecord(client, oldAvatarFile.id);
                await logActivity({
                    userId,
                    action: "file.deleted",
                    entityType: "file",
                    entityId: oldAvatarFile.id,
                    metadata: {
                        purpose: "avatar",
                    },
                });
            } catch (cleanupError) {
                console.error('Failed to clean up old avatar:', cleanupError);
            }
        }
    await logActivity({
        userId,
        action: "file.uploaded",
        entityType: "file",
        entityId: updatedAvatarFile.id,
        metadata: {
            purpose: "avatar",
            mimeType: updatedAvatarFile.mime_type,
            sizeBytes: updatedAvatarFile.size_bytes,
        },
    });
        return updatedAvatarFile;

    } catch (error) {
        try {
            await client?.query('ROLLBACK');
        } catch (rollbackError) {
            console.error('Avatar transaction rollback failed:', rollbackError);
        }

        try {
            await deleteAvatarFile(newStoredName);
        } catch (cleanupError) {
            console.error('Failed to delete new avatar file:', cleanupError);
        }

        throw error;

    } finally {
        client?.release();
    }
}

export interface response {
    buffer: Buffer;
    contentType: string;
}

export async function getAvatar(userId: string): Promise<response | null> {

    const client = await pool.connect();
    let avatarFile: FileRecord | null;

    try {
        avatarFile = await findUserAvatarFile(client, userId);
    } finally {
        client.release();
    }

    if (!avatarFile) {
        return null;
    }

    const buffer = await readAvatarFile(avatarFile.stored_name);
    const contentType = avatarFile.mime_type;

    return { buffer, contentType };
}

export async function deleteAvatar(userId: string): Promise<boolean> {

    const client = await pool.connect();
    let oldAvatarFile: FileRecord | null;

    try {
        oldAvatarFile = await findUserAvatarFile(client, userId);

        if (!oldAvatarFile) {
            return false;
        }

        await client.query('BEGIN');

        const cleared = await clearUserAvatar(client, userId);

        if (!cleared) {
            throw new Error('Failed to clear user avatar.');
        }

        await client.query('COMMIT');

    } catch (error) {
        try {
            await client.query('ROLLBACK');
        } catch (rollbackError) {
            console.error('Avatar deletion rollback failed:', rollbackError);
        }

        throw error;

    } finally {
        client.release();
    }

    // Delete metadata and physical file after clearing the user reference.
    const cleanupClient = await pool.connect();

    try {
        await deleteFileRecord(cleanupClient, oldAvatarFile.id);
    } finally {
        cleanupClient.release();
    }

    await deleteAvatarFile(oldAvatarFile.stored_name);
    
    await logActivity({
    userId,
    action: "file.deleted",
    entityType: "file",
    entityId: oldAvatarFile.id,
    metadata: {
        purpose: "avatar",
    },
    });

    return true;
}
