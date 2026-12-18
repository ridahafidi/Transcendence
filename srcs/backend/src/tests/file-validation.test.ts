
import assert from 'node:assert/strict';
import { validateFile } from '@/modules/files/services/file-validation.service';
import type { InputFileValidation } from '@/modules/files/types/file-validation.types';

function makeInput(
    originalFileName: string,
    MIMEType: string,
    buffer: Buffer = Buffer.from('test file content'),
): InputFileValidation {
    return {
        originalFileName,
        MIMEType,
        FileBuffer: buffer,
        FileSize: buffer.length,
    };
}

function main(): void {
    console.log('\nFILE VALIDATION SERVICE TESTS\n');

    // TEST 1: All supported extensions and MIME types.
    const supportedFiles = [
        { extension: 'jpg', mime: 'image/jpeg', previewable: true },
        { extension: 'jpeg', mime: 'image/jpeg', previewable: true },
        { extension: 'png', mime: 'image/png', previewable: true },
        { extension: 'gif', mime: 'image/gif', previewable: true },
        { extension: 'webp', mime: 'image/webp', previewable: true },
        { extension: 'pdf', mime: 'application/pdf', previewable: true },
        { extension: 'txt', mime: 'text/plain', previewable: false },
        { extension: 'csv', mime: 'text/csv', previewable: false },
        { extension: 'zip', mime: 'application/zip', previewable: false },
    ];

    for (const file of supportedFiles) {
        const result = validateFile(
            makeInput(`test-file.${file.extension}`, file.mime),
        );

        assert.equal(result.extension, file.extension);
        assert.equal(result.MIMEType, file.mime);
        assert.equal(result.isPreviewable, file.previewable);
    }

    console.log('[PASS] Accept all supported extensions and MIME types');

    // TEST 2: Extension matching is case-insensitive.
    const uppercaseResult = validateFile(
        makeInput('IMAGE.PNG', 'image/png'),
    );

    assert.equal(uppercaseResult.extension, 'png');

    console.log('[PASS] Normalize uppercase file extensions');

    // TEST 3: MIME type normalization.
    const normalizedMIME = validateFile(
        makeInput('document.PDF', ' APPLICATION/PDF '),
    );

    assert.equal(normalizedMIME.MIMEType, 'application/pdf');

    console.log('[PASS] Normalize MIME types');

    // TEST 4: Reject unsupported extensions.
    assert.throws(() =>
        validateFile(makeInput('script.exe', 'application/octet-stream')),
    );

    console.log('[PASS] Reject unsupported extensions');

    // TEST 5: Reject extension and MIME mismatches.
    assert.throws(() =>
        validateFile(makeInput('image.png', 'image/jpeg')),
    );

    assert.throws(() =>
        validateFile(makeInput('document.pdf', 'text/plain')),
    );

    console.log('[PASS] Reject mismatched extensions and MIME types');

    // TEST 6: Reject empty files.
    assert.throws(() =>
        validateFile(makeInput('empty.png', 'image/png', Buffer.alloc(0))),
    );

    console.log('[PASS] Reject empty files');

    // TEST 7: Reject files exceeding the maximum size.
    const oversizedBuffer = Buffer.alloc(10 * 1024 * 1024 + 1);

    assert.throws(() =>
        validateFile(makeInput('large.png', 'image/png', oversizedBuffer)),
    );

    console.log('[PASS] Reject files exceeding 10 MiB');

    // TEST 8: Reject inconsistent file sizes.
    const inconsistentInput = makeInput('test.png', 'image/png');
    inconsistentInput.FileSize += 1;

    assert.throws(() => validateFile(inconsistentInput));

    console.log('[PASS] Reject inconsistent file sizes');

    // TEST 9: Reject filenames without a valid extension.
    assert.throws(() =>
        validateFile(makeInput('no-extension', 'image/png')),
    );

    assert.throws(() =>
        validateFile(makeInput('invalid.', 'image/png')),
    );

    console.log('[PASS] Reject filenames without valid extensions');

    console.log('\nALL FILE VALIDATION TESTS PASSED');
}

try {
    main();
} catch (error) {
    console.error('\n[FAIL] File validation test failed:', error);
    process.exitCode = 1;
}
