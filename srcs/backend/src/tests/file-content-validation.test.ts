
import assert from 'node:assert/strict';
import type { InputFileValidation } from '@/modules/files/types/file-validation.types';
import { fileContentValidation } from '@/modules/files/services/file-content-validation.service';

function makeInput(
    MIMEType: string,
    buffer: Buffer,
    originalFileName = 'test-file',
): InputFileValidation {
    return {
        originalFileName,
        MIMEType,
        FileBuffer: buffer,
        FileSize: buffer.length,
    };
}

function main(): void {
    console.log('\nFILE CONTENT VALIDATION TESTS\n');

    // TEST 1: Valid PNG signature.
    const pngBuffer = Buffer.from([
        0x89, 0x50, 0x4E, 0x47,
        0x0D, 0x0A, 0x1A, 0x0A,
    ]);

    assert.doesNotThrow(() =>
        fileContentValidation(makeInput('image/png', pngBuffer)),
    );
    console.log('[PASS] Accept valid PNG signature');

    // TEST 2: Valid JPEG signature.
    const jpegBuffer = Buffer.from([0xFF, 0xD8, 0xFF, 0x00]);

    assert.doesNotThrow(() =>
        fileContentValidation(makeInput('image/jpeg', jpegBuffer)),
    );
    console.log('[PASS] Accept valid JPEG signature');

    // TEST 3: Valid GIF signature.
    const gifBuffer = Buffer.from('GIF89a');

    assert.doesNotThrow(() =>
        fileContentValidation(makeInput('image/gif', gifBuffer)),
    );
    console.log('[PASS] Accept valid GIF signature');

    // TEST 4: Valid WebP signature.
    const webpBuffer = Buffer.concat([
        Buffer.from('RIFF'),
        Buffer.from([4, 0, 0, 0]),
        Buffer.from('WEBP'),
        Buffer.from('data'),
    ]);

    assert.doesNotThrow(() =>
        fileContentValidation(makeInput('image/webp', webpBuffer)),
    );
    console.log('[PASS] Accept valid WebP signature');

    // TEST 5: Valid PDF signature.
    const pdfBuffer = Buffer.from('%PDF-1.7\nTest PDF content');

    assert.doesNotThrow(() =>
        fileContentValidation(makeInput('application/pdf', pdfBuffer)),
    );
    console.log('[PASS] Accept valid PDF signature');

    // TEST 6: Valid ZIP signature.
    const zipBuffer = Buffer.from([
        0x50, 0x4B, 0x03, 0x04,
        0x00, 0x00, 0x00, 0x00,
    ]);

    assert.doesNotThrow(() =>
        fileContentValidation(makeInput('application/zip', zipBuffer)),
    );
    console.log('[PASS] Accept valid ZIP signature');

    // TEST 7: Valid UTF-8 text.
    const textBuffer = Buffer.from('Hello, this is a valid text file.', 'utf8');

    assert.doesNotThrow(() =>
        fileContentValidation(makeInput('text/plain', textBuffer)),
    );
    console.log('[PASS] Accept valid UTF-8 text');

    // TEST 8: Valid CSV content.
    const csvBuffer = Buffer.from(
        'name,email\nAlice,alice@example.com\nBob,bob@example.com',
        'utf8',
    );

    assert.doesNotThrow(() =>
        fileContentValidation(makeInput('text/csv', csvBuffer)),
    );
    console.log('[PASS] Accept valid CSV content');

    // TEST 9: Reject incorrect image signatures.
    assert.throws(() =>
        fileContentValidation(
            makeInput('image/png', Buffer.from('This is not a PNG')),
        ),
    );

    assert.throws(() =>
        fileContentValidation(
            makeInput('image/jpeg', Buffer.from('Not a JPEG')),
        ),
    );

    console.log('[PASS] Reject invalid image signatures');

    // TEST 10: Reject mismatched MIME type and content.
    assert.throws(() =>
        fileContentValidation(makeInput('image/png', jpegBuffer)),
    );

    assert.throws(() =>
        fileContentValidation(makeInput('application/pdf', pngBuffer)),
    );

    console.log('[PASS] Reject MIME type and content mismatches');

    // TEST 11: Reject invalid UTF-8.
    const invalidUTF8 = Buffer.from([0xC3, 0x28]);

    assert.throws(() =>
        fileContentValidation(makeInput('text/plain', invalidUTF8)),
    );

    console.log('[PASS] Reject invalid UTF-8 text');

    // TEST 12: Reject CSV without a delimiter.
    const invalidCSV = Buffer.from('This is just ordinary text', 'utf8');

    assert.throws(() =>
        fileContentValidation(makeInput('text/csv', invalidCSV)),
    );

    console.log('[PASS] Reject CSV without a comma or semicolon');

    // TEST 13: Reject unsupported MIME types.
    assert.throws(() =>
        fileContentValidation(
            makeInput('application/octet-stream', Buffer.from('test')),
        ),
    );

    console.log('[PASS] Reject unsupported MIME types');

    // TEST 14: Reject inconsistent file sizes.
    const inconsistentInput = makeInput('text/plain', textBuffer);
    inconsistentInput.FileSize += 1;

    assert.throws(() => fileContentValidation(inconsistentInput));

    console.log('[PASS] Reject inconsistent file sizes');

    console.log('\nALL FILE CONTENT VALIDATION TESTS PASSED');
}

try {
    main();
} catch (error) {
    console.error('\n[FAIL] File content validation test failed:', error);
    process.exitCode = 1;
}
