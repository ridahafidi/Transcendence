import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { pool } from '@/config/database';
import {
    deleteAvatar,
    getAvatar,
    uploadAvatar
} from '@/modules/files/services/file.service';
import {
    deleteGeneralFile,
    getGeneralFile,
    uploadGeneralFile
} from '@/modules/files/services/general-file.service';
import {
    deleteAvatarFile,
    deleteFile,
    readAvatarFile,
    readTheFile,
    saveAvatarFile
} from '@/modules/files/services/local-storage.service';
import { findFileById } from '@/modules/files/repositories/file.repository';

async function deleteIfExists(
    deleteStoredFile: (fileName: string) => Promise<void>,
    fileName: string
): Promise<void> {
    try {
        await deleteStoredFile(fileName);
    } catch (error) {
        if (
            typeof error === 'object' &&
            error !== null &&
            'code' in error &&
            error.code === 'ENOENT'
        ) {
            return;
        }
        throw error;
    }
}

async function main(): Promise<void> {
    const testId = randomUUID();
    let userId: string | null = null;
    let avatarSourceName: string | null = null;
    let avatarStoredName: string | null = null;
    let generalStoredName: string | null = null;

    try {
        const userResult = await pool.query<{ id: string }>(
            `INSERT INTO users (email, username, global_role, badge_color)
             VALUES ($1, $2, 'USER', '#abcdef')
             RETURNING id::TEXT AS id`,
            [`file-path-test-${testId}@example.test`, `file_path_test_${testId.replaceAll('-', '')}`]
        );
        userId = userResult.rows[0].id;

        const imageBuffer = Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ1sAAAAASUVORK5CYII=',
            'base64'
        );
        avatarSourceName = await saveAvatarFile(imageBuffer, 'png');
        const avatarSource = avatarSourceName;
        const avatar = await uploadAvatar(userId, avatarSource);
        assert.ok(avatar);
        const avatarFileName = avatar.stored_name;
        avatarStoredName = avatarFileName;
        await deleteAvatarFile(avatarSource);
        avatarSourceName = null;

        const archiveBuffer = Buffer.from('PK\u0003\u0004file-storage-path-test');
        const generalFile = await uploadGeneralFile(userId, {
            buffer: archiveBuffer,
            originalName: 'storage-path-test.zip',
            mimeType: 'application/zip'
        });

        const client: PoolClient = await pool.connect();
        let storedGeneralFile;
        try {
            storedGeneralFile = await findFileById(client, generalFile.id);
        } finally {
            client.release();
        }
        assert.ok(storedGeneralFile);
        const generalFileName = storedGeneralFile.stored_name;
        generalStoredName = generalFileName;

        assert.deepEqual((await getAvatar(userId))?.buffer, imageBuffer);
        assert.deepEqual((await getGeneralFile(userId, generalFile.id)).buffer, archiveBuffer);
        await assert.rejects(() => readTheFile(avatarFileName), { code: 'ENOENT' });
        await assert.rejects(() => readAvatarFile(generalFileName), { code: 'ENOENT' });

        assert.equal(await deleteAvatar(userId), true);
        await deleteGeneralFile(userId, generalFile.id);
        await assert.rejects(() => readAvatarFile(avatarFileName), { code: 'ENOENT' });
        await assert.rejects(() => readTheFile(generalFileName), { code: 'ENOENT' });

        console.log('[PASS] Avatar and general file services use separate directories');
        console.log('[PASS] Upload, read, and delete files from their configured areas');
    } catch (error) {
        console.error('[FAIL] File storage path integration test failed:', error);
        process.exitCode = 1;
    } finally {
        if (userId) {
            let remainingFiles: Array<{ stored_name: string; storage_path: string }> = [];
            const cleanupClient = await pool.connect();
            try {
                const result = await cleanupClient.query<{
                    stored_name: string;
                    storage_path: string;
                }>(
                    `SELECT stored_name, storage_path
                     FROM files
                     WHERE owner_id = $1`,
                    [userId]
                );
                remainingFiles = result.rows;
                await cleanupClient.query('DELETE FROM files WHERE owner_id = $1', [userId]);
                await cleanupClient.query('DELETE FROM users WHERE id = $1', [userId]);
            } finally {
                cleanupClient.release();
            }

            for (const file of remainingFiles) {
                const deleteStoredFile = file.storage_path.includes('/uploads/avatars/')
                    ? deleteAvatarFile
                    : deleteFile;
                try {
                    await deleteStoredFile(file.stored_name);
                } catch (cleanupError) {
                    console.error('Failed to clean up integration test file:', cleanupError);
                    process.exitCode = 1;
                }
            }
        }

        if (avatarSourceName) {
            await deleteIfExists(deleteAvatarFile, avatarSourceName);
        }
        if (avatarStoredName) {
            await deleteIfExists(deleteAvatarFile, avatarStoredName);
        }
        if (generalStoredName) {
            await deleteIfExists(deleteFile, generalStoredName);
        }

        await pool.end();
    }
}

main().catch((error: unknown) => {
    console.error('[FATAL]', error);
    process.exitCode = 1;
});
