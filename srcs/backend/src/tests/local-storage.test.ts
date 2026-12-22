import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import {
    saveFile,
    readTheFile,
    deleteFile,
} from '../modules/files/services/local-storage.service';

async function main(): Promise<void> {
    console.log('\nLOCAL STORAGE SERVICE TESTS\n');

    let savedFileName: string | undefined;

    try {
        // TEST 1: SAVE
        const originalBuffer = Buffer.from('Storage service test data');

        savedFileName = await saveFile(originalBuffer, 'png');

        assert.match(savedFileName, /^[0-9a-f-]{36}\.png$/);
        console.log('[PASS] Save file');

        // TEST 2: READ
        const retrievedBuffer = await readTheFile(savedFileName);

        assert.deepEqual(retrievedBuffer, originalBuffer);
        console.log('[PASS] Read file and compare contents');

        // TEST 3: DELETE
        await deleteFile(savedFileName);
        savedFileName = undefined;

        console.log('[PASS] Delete file');

        // TEST 4: INVALID INPUT
        await assert.rejects(() => saveFile(originalBuffer, 'exe'));
        await assert.rejects(() => saveFile(Buffer.alloc(0), 'png'));
        await assert.rejects(() => readTheFile('../../.env'));

        console.log('[PASS] Reject invalid inputs');

        // TEST 5: NONEXISTENT FILE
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
    }
}

main().catch((error: unknown) => {
    console.error('\n[FAIL]', error);
    process.exitCode = 1;
});
