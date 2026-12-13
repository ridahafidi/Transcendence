import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import {
    saveFile,
    readTheFile,
    deleteFile,
    saveAvatarFile,
    readAvatarFile,
    deleteAvatarFile,
} from '../modules/files/services/local-storage.service';

async function main(): Promise<void> {
    console.log('\nLOCAL STORAGE SERVICE TESTS\n');

    let savedFileName: string | undefined;
    let savedArchiveName: string | undefined;
    let savedAvatarName: string | undefined;

    try {
        // TEST 1: SAVE
        const originalBuffer = Buffer.from('Storage service test data');

        savedFileName = await saveFile(originalBuffer, 'png');
        const generalFileName = savedFileName;

        assert.match(generalFileName, /^[0-9a-f-]{36}\.png$/);
        console.log('[PASS] Save file');

        // TEST 2: READ
        const retrievedBuffer = await readTheFile(generalFileName);

        assert.deepEqual(retrievedBuffer, originalBuffer);
        await assert.rejects(
            () => readAvatarFile(generalFileName),
            { code: 'ENOENT' },
        );
        console.log('[PASS] Read file and compare contents');

        // TEST 3: DELETE
        await deleteFile(savedFileName);
        savedFileName = undefined;

        console.log('[PASS] Delete file');

        // TEST 4: GENERAL FILE EXTENSIONS
        savedArchiveName = await saveFile(originalBuffer, 'zip');
        assert.match(savedArchiveName, /^[0-9a-f-]{36}\.zip$/);
        assert.deepEqual(await readTheFile(savedArchiveName), originalBuffer);
        await deleteFile(savedArchiveName);
        savedArchiveName = undefined;
        console.log('[PASS] Save and read a non-image file');

        // TEST 5: AVATAR FILES USE A SEPARATE DIRECTORY
        const avatarFileName = await saveAvatarFile(originalBuffer, 'png');
        savedAvatarName = avatarFileName;
        assert.deepEqual(await readAvatarFile(avatarFileName), originalBuffer);
        await assert.rejects(
            () => readTheFile(avatarFileName),
            { code: 'ENOENT' },
        );
        await deleteAvatarFile(avatarFileName);
        savedAvatarName = undefined;
        console.log('[PASS] Store avatar files separately');

        // TEST 6: INVALID INPUT
        await assert.rejects(() => saveFile(originalBuffer, 'bad-ext'));
        await assert.rejects(() => saveFile(Buffer.alloc(0), 'png'));
        await assert.rejects(() => readTheFile('../../.env'));

        console.log('[PASS] Reject invalid inputs');

        // TEST 7: NONEXISTENT FILE
        const missingFileName = `${randomUUID()}.png`;

        await assert.rejects(
            () => readTheFile(missingFileName),
            { code: 'ENOENT' },
        );

        await assert.rejects(
            () => deleteFile(missingFileName),
            { code: 'ENOENT' },
        );

        console.log('[PASS] Handle nonexistent files');

        console.log('\nALL TESTS PASSED');
    } finally {
        // Clean up even if an assertion fails.
        if (savedFileName) {
            await deleteFile(savedFileName);
        }
        if (savedArchiveName) {
            await deleteFile(savedArchiveName);
        }
        if (savedAvatarName) {
            await deleteAvatarFile(savedAvatarName);
        }
    }
}

main().catch((error: unknown) => {
    console.error('\n[FAIL]', error);
    process.exitCode = 1;
});
