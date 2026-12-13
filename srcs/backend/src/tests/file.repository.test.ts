
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { pool } from '@/config/database';
import {
    createFile,
    findFileById,
    findUserAvatarFile,
    updateUserAvatar,
    clearUserAvatar,
    deleteFileRecord,
    type CreateFileData,
} from '../modules/files/repositories/file.repository';
import {
    findAccessibleFile,
    isWorkspaceMember,
    listFiles,
} from '../modules/files/repositories/general-file.repository';

async function main(): Promise<void> {
    const client = await pool.connect();
    let transactionStarted = false;

    try {
        console.log('\n================================');
        console.log(' FILE REPOSITORY INTEGRATION TESTS');
        console.log('================================\n');

        await client.query('BEGIN');
        transactionStarted = true;

        const testId = randomUUID();
        const userResult = await client.query<{ id: string }>(
            `INSERT INTO users (email, username, global_role, badge_color)
             VALUES ($1, $2, 'USER', '#abcdef')
             RETURNING id::TEXT AS id`,
            [`file-test-${testId}@example.test`, `file_test_${testId.replaceAll('-', '')}`]
        );
        const userId = userResult.rows[0].id;

        console.log('[PASS] Create isolated test owner');

        // Create a temporary file record.
        const fileData: CreateFileData = {
            owner_id: userId,
            original_name: 'repository-test.png',
            stored_name: 'repository-test.png',
            mime_type: 'image/png',
            size_bytes: '123',
            storage_path: '/tmp/repository-test.png',
        };

        const createdFile = await createFile(client, fileData);

        assert.ok(createdFile, 'createFile returned null.');
        assert.equal(createdFile.owner_id, userId);
        assert.equal(createdFile.original_name, fileData.original_name);
        assert.equal(createdFile.stored_name, fileData.stored_name);
        assert.equal(createdFile.mime_type, fileData.mime_type);
        assert.equal(createdFile.size_bytes, fileData.size_bytes);
        assert.equal(createdFile.storage_path, fileData.storage_path);

        const fileId = createdFile.id;

        console.log('[PASS] createFile');

        const privateFiles = await listFiles(client, userId, {
            scope: 'mine',
            limit: 100,
            offset: 0,
        });
        assert.ok(privateFiles.files.some((file) => file.id === fileId));
        assert.ok(privateFiles.total >= 1);
        console.log('[PASS] List private files');

        const accessibleFile = await findAccessibleFile(client, fileId, userId);
        assert.ok(accessibleFile);
        assert.equal(accessibleFile.can_delete, true);
        console.log('[PASS] Find accessible file and deletion rights');

        const workspaceResult = await client.query<{ id: string }>(
            `INSERT INTO workspaces (name, created_by)
             VALUES ('file-repository-test', $1)
             RETURNING id::TEXT AS id`,
            [userId]
        );
        const workspaceId = workspaceResult.rows[0].id;
        await client.query(
            `INSERT INTO workspace_members (workspace_id, user_id, role)
             VALUES ($1, $2, 'OWNER')`,
            [workspaceId, userId]
        );
        assert.equal(await isWorkspaceMember(client, workspaceId, userId), true);

        const workspaceFile = await createFile(client, {
            ...fileData,
            original_name: 'workspace-repository-test.zip',
            stored_name: 'workspace-repository-test.zip',
            workspace_id: workspaceId,
            visibility: 'WORKSPACE',
        });
        assert.ok(workspaceFile);

        const workspaceFiles = await listFiles(client, userId, {
            scope: 'workspace',
            workspaceId,
            limit: 100,
            offset: 0,
        });
        assert.ok(workspaceFiles.files.some((file) => file.id === workspaceFile.id));

        const allFiles = await listFiles(client, userId, {
            scope: 'all',
            limit: 100,
            offset: 0,
        });
        assert.ok(allFiles.files.some((file) => file.id === fileId));
        assert.ok(allFiles.files.some((file) => file.id === workspaceFile.id));
        console.log('[PASS] List accessible workspace and all files');

        // Find the file by its ID.
        const foundFile = await findFileById(client, fileId);

        assert.ok(foundFile, 'findFileById returned null.');
        assert.equal(foundFile.id, fileId);
        assert.equal(foundFile.owner_id, userId);

        console.log('[PASS] findFileById');

        // Associate the file with the user.
        const updated = await updateUserAvatar(client, userId, fileId);

        assert.equal(updated, true, 'updateUserAvatar should return true.');

        console.log('[PASS] updateUserAvatar');

        // Find the user's avatar and verify ownership.
        const avatar = await findUserAvatarFile(client, userId);

        assert.ok(avatar, 'findUserAvatarFile returned null.');
        assert.equal(avatar.id, fileId);
        assert.equal(avatar.owner_id, userId);

        console.log('[PASS] findUserAvatarFile');

        const privateFilesWithAvatar = await listFiles(client, userId, {
            scope: 'mine',
            limit: 100,
            offset: 0,
        });
        assert.equal(privateFilesWithAvatar.files.some((file) => file.id === fileId), false);
        console.log('[PASS] Exclude avatar files from general listings');

        // Clear the user's avatar.
        const cleared = await clearUserAvatar(client, userId);

        assert.equal(cleared, true, 'clearUserAvatar should return true.');

        const avatarAfterClear = await findUserAvatarFile(client, userId);

        assert.equal(
            avatarAfterClear,
            null,
            'Avatar should be null after clearing.'
        );

        console.log('[PASS] clearUserAvatar');

        // Associate it again to test deleting an attached file.
        const updatedAgain = await updateUserAvatar(client, userId, fileId);

        assert.equal(updatedAgain, true);

        // Delete the file record.
        const deleted = await deleteFileRecord(client, fileId);

        assert.equal(deleted, true, 'deleteFileRecord should return true.');

        const deletedFile = await findFileById(client, fileId);

        assert.equal(deletedFile, null, 'Deleted file should not be found.');

        // The FK ON DELETE SET NULL should clear the avatar reference.
        const avatarAfterDelete = await findUserAvatarFile(client, userId);

        assert.equal(
            avatarAfterDelete,
            null,
            'Deleting the file should clear the avatar reference.'
        );

        console.log('[PASS] deleteFileRecord');
        console.log('[PASS] Foreign key ON DELETE SET NULL');

        console.log('\nALL REPOSITORY TESTS PASSED');
    } catch (error) {
        console.error('\n[FAIL] Repository integration test failed.');
        console.error(error);
        process.exitCode = 1;
    } finally {
        try {
            if (transactionStarted) {
                await client.query('ROLLBACK');
                console.log('\n[PASS] Transaction rolled back — database changes restored.');
            }
        } catch (rollbackError) {
            console.error('[CRITICAL] Could not roll back test transaction:', rollbackError);
            process.exitCode = 1;
        } finally {
            client.release();
            await pool.end();
        }
    }
}

main().catch((error: unknown) => {
    console.error('[FATAL]', error);
    process.exitCode = 1;
});
