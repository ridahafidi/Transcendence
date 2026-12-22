
import assert from 'node:assert/strict';
import type { PoolClient } from 'pg';

import { pool } from '@/config/database';

import {
    uploadAvatar,
    getAvatar,
    deleteAvatar,
} from '@/modules/files/services/file.service';

import {
    saveAvatarFile,
    readAvatarFile,
    deleteAvatarFile,
} from '@/modules/files/services/local-storage.service';

import {
    findUserAvatarFile,
} from '@/modules/files/repositories/file.repository';

async function main(): Promise<void> {
    let userId: string | null = null;

    const sourceFileNames: string[] = [];
    const uploadedFileNames: string[] = [];

    try {
        console.log('\n================================');
        console.log(' AVATAR SERVICE INTEGRATION TESTS');
        console.log('================================\n');

        // 1. Find a user who currently has no avatar.
        const client: PoolClient = await pool.connect();

        let testUserId: string;

        try {
            const userResult = await client.query<{ id: string }>(
                `SELECT id
                 FROM users
                 WHERE avatar_file_id IS NULL
                 ORDER BY id
                 LIMIT 1`
            );

            assert.ok(
                userResult.rows[0],
                'No user without an avatar is available for testing.'
            );

            testUserId = userResult.rows[0].id;
            userId = testUserId;

        } finally {
            client.release();
        }

        console.log('[PASS] Find test user without an avatar');

        // 2. Create the first test image.
        const firstImageBuffer = Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ1sAAAAASUVORK5CYII=',
            'base64'
        );

        const firstSourceFile = await saveAvatarFile(firstImageBuffer, 'png');
        sourceFileNames.push(firstSourceFile);

        console.log('[PASS] Create first test image');

        // 3. Upload the first avatar.
        const firstAvatar = await uploadAvatar(
            testUserId,
            firstSourceFile
        );

        assert.ok(firstAvatar, 'First avatar upload returned no file record.');

        const firstAvatarId = firstAvatar.id;
        const firstAvatarFileName = firstAvatar.stored_name;

        uploadedFileNames.push(firstAvatarFileName);

        assert.equal(firstAvatar.owner_id, testUserId);
        assert.equal(firstAvatar.mime_type, 'image/png');

        console.log('[PASS] Upload first avatar');

        // 4. Verify first avatar database association.
        const firstVerifyClient: PoolClient = await pool.connect();

        try {
            const avatarRecord = await findUserAvatarFile(
                firstVerifyClient,
                testUserId
            );

            assert.ok(avatarRecord);
            assert.equal(avatarRecord.id, firstAvatarId);

        } finally {
            firstVerifyClient.release();
        }

        console.log('[PASS] Verify first avatar database association');

        // 5. Retrieve and verify first avatar.
        const firstRetrievedAvatar = await getAvatar(testUserId);

        assert.ok(firstRetrievedAvatar);

        assert.deepEqual(
            firstRetrievedAvatar.buffer,
            firstImageBuffer
        );

        assert.equal(firstRetrievedAvatar.contentType, 'image/png');

        console.log('[PASS] Retrieve first avatar');

        // 6. Create a different replacement test image.
        const secondImageBuffer = Buffer.concat([
            firstImageBuffer,
            Buffer.from('replacement-avatar-test')
        ]);

        const secondSourceFile = await saveAvatarFile(secondImageBuffer, 'png');
        sourceFileNames.push(secondSourceFile);

        console.log('[PASS] Create replacement test image');

        // 7. Upload the replacement avatar.
        const secondAvatar = await uploadAvatar(
            testUserId,
            secondSourceFile
        );

        assert.ok(secondAvatar, 'Replacement upload returned no file record.');

        const secondAvatarId = secondAvatar.id;
        const secondAvatarFileName = secondAvatar.stored_name;

        uploadedFileNames.push(secondAvatarFileName);

        assert.notEqual(
            secondAvatarId,
            firstAvatarId,
            'Replacement avatar should have a different file ID.'
        );

        assert.equal(secondAvatar.owner_id, testUserId);
        assert.equal(secondAvatar.mime_type, 'image/png');

        console.log('[PASS] Upload replacement avatar');

        // 8. Verify the user now references the replacement.
        const replacementClient: PoolClient = await pool.connect();

        try {
            const currentAvatar = await findUserAvatarFile(
                replacementClient,
                testUserId
            );

            assert.ok(currentAvatar);
            assert.equal(currentAvatar.id, secondAvatarId);

            const oldRecord = await replacementClient.query(
                'SELECT id FROM files WHERE id = $1',
                [firstAvatarId]
            );

            assert.equal(
                oldRecord.rowCount,
                0,
                'Old avatar database record was not deleted.'
            );

        } finally {
            replacementClient.release();
        }

        console.log('[PASS] Verify replacement database association');
        console.log('[PASS] Verify old avatar metadata removal');

        // 9. Verify the old physical file was deleted.
        await assert.rejects(
            () => readAvatarFile(firstAvatarFileName),
            { code: 'ENOENT' }
        );

        console.log('[PASS] Verify old physical avatar removal');

        // 10. Retrieve and verify replacement image.
        const secondRetrievedAvatar = await getAvatar(testUserId);

        assert.ok(secondRetrievedAvatar);

        assert.deepEqual(
            secondRetrievedAvatar.buffer,
            secondImageBuffer,
            'Retrieved replacement does not match uploaded image.'
        );

        assert.equal(secondRetrievedAvatar.contentType, 'image/png');

        console.log('[PASS] Retrieve replacement avatar');
        console.log('[PASS] Compare replacement image bytes');

        // 11. Delete the replacement avatar.
        const deleted = await deleteAvatar(testUserId);

        assert.equal(deleted, true);

        console.log('[PASS] Delete replacement avatar');

        // 12. Verify no avatar association or metadata remains.
        const deleteVerifyClient: PoolClient = await pool.connect();

        try {
            const avatarAfterDelete = await findUserAvatarFile(
                deleteVerifyClient,
                testUserId
            );

            assert.equal(
                avatarAfterDelete,
                null,
                'Avatar association still exists after deletion.'
            );

            const remainingRecord = await deleteVerifyClient.query(
                'SELECT id FROM files WHERE id = $1',
                [secondAvatarId]
            );

            assert.equal(
                remainingRecord.rowCount,
                0,
                'Replacement metadata still exists after deletion.'
            );

        } finally {
            deleteVerifyClient.release();
        }

        console.log('[PASS] Verify replacement metadata removal');

        // 13. Verify replacement physical file deletion.
        await assert.rejects(
            () => readAvatarFile(secondAvatarFileName),
            { code: 'ENOENT' }
        );

        console.log('[PASS] Verify replacement physical file removal');

        // 14. Verify deleting a nonexistent avatar.
        const secondDelete = await deleteAvatar(testUserId);

        assert.equal(secondDelete, false);

        console.log('[PASS] Handle user without an avatar');

        console.log('\n================================');
        console.log(' ALL AVATAR SERVICE TESTS PASSED');
        console.log('================================\n');

    } catch (error) {
        console.error('\n[FAIL] Avatar service test failed.');
        console.error(error);

        process.exitCode = 1;

    } finally {
        // Clean up test database records if a test failed.
        if (userId && sourceFileNames.length > 0) {
            const cleanupClient: PoolClient = await pool.connect();

            try {
                await cleanupClient.query('BEGIN');

                const testFiles = await cleanupClient.query<{
                    id: string;
                    stored_name: string;
                }>(
                    `SELECT id, stored_name
                     FROM files
                     WHERE owner_id = $1
                       AND original_name = ANY($2::text[])`,
                    [userId, sourceFileNames]
                );

                const testFileIds = testFiles.rows.map(file => file.id);

                if (testFileIds.length > 0) {
                    await cleanupClient.query(
                        `UPDATE users
                         SET avatar_file_id = NULL
                         WHERE id = $1
                           AND avatar_file_id = ANY($2::bigint[])`,
                        [userId, testFileIds]
                    );

                    await cleanupClient.query(
                        `DELETE FROM files
                         WHERE id = ANY($1::bigint[])`,
                        [testFileIds]
                    );

                    for (const file of testFiles.rows) {
                        if (!uploadedFileNames.includes(file.stored_name)) {
                            uploadedFileNames.push(file.stored_name);
                        }
                    }
                }

                await cleanupClient.query('COMMIT');

            } catch (cleanupError) {
                try {
                    await cleanupClient.query('ROLLBACK');
                } catch {
                    console.error('[CLEANUP] Rollback failed.');
                }

                console.error(
                    '[CLEANUP] Database cleanup failed:',
                    cleanupError
                );

                process.exitCode = 1;

            } finally {
                cleanupClient.release();
            }
        }

        // Remove all physical test files.
        const allFiles = [
            ...new Set([
                ...uploadedFileNames,
                ...sourceFileNames
            ])
        ];

        for (const fileName of allFiles) {
            try {
                await deleteAvatarFile(fileName);

            } catch (error) {
                if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
                    console.error(
                        `[CLEANUP] Failed to delete ${fileName}:`,
                        error
                    );

                    process.exitCode = 1;
                }
            }
        }

        await pool.end();
    }
}

main().catch((error: unknown) => {
    console.error('[FATAL]', error);
    process.exitCode = 1;
});
