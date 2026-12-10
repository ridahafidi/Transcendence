
import assert from 'node:assert/strict';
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

async function main(): Promise<void> {
    const client = await pool.connect();
    let transactionStarted = false;

    try {
        console.log('\n================================');
        console.log(' FILE REPOSITORY INTEGRATION TESTS');
        console.log('================================\n');

        await client.query('BEGIN');
        transactionStarted = true;

        // Find an existing user to own the temporary file.
        const userResult = await client.query<{ id: string }>(
            'SELECT id FROM users ORDER BY id LIMIT 1'
        );

        const user = userResult.rows[0];

        assert.ok(user, 'No user exists in the database.');
        const userId = user.id;

        console.log('[PASS] Find existing test owner');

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
