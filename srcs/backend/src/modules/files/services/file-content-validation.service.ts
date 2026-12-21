import { AppError } from '@/errors/app-error';
import type { InputFileValidation } from '@/modules/files/types/file-validation.types';
import type { SupportedMIMEType } from '@repo/contracts';

const PNG_SIGNATURE = Buffer.from([
    0x89, 0x50, 0x4E, 0x47,
    0x0D, 0x0A, 0x1A, 0x0A,
]);

const JPEG_SIGNATURE = Buffer.from([0xFF, 0xD8, 0xFF]);

const GIF_SIGNATURES = [
    Buffer.from('GIF87a'),
    Buffer.from('GIF89a'),
];

const WEBP_RIFF_SIGNATURE = Buffer.from('RIFF');
const WEBP_SIGNATURE = Buffer.from('WEBP');

const PDF_SIGNATURE = Buffer.from('%PDF-');

const ZIP_SIGNATURES = [
    Buffer.from([0x50, 0x4B, 0x03, 0x04]),
    Buffer.from([0x50, 0x4B, 0x05, 0x06]),
    Buffer.from([0x50, 0x4B, 0x07, 0x08]),
];

const UTF8_BOM = Buffer.from([0xEF, 0xBB, 0xBF]);

export function isPNG(buffer: Buffer): boolean {
    return (
        buffer.length >= PNG_SIGNATURE.length &&
        buffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)
    );
}

export function isJPEG(buffer: Buffer): boolean {
    return (
        buffer.length >= JPEG_SIGNATURE.length &&
        buffer.subarray(0, JPEG_SIGNATURE.length).equals(JPEG_SIGNATURE)
    );
}

export function isGIF(buffer: Buffer): boolean {
    return GIF_SIGNATURES.some(
        (signature) =>
            buffer.length >= signature.length &&
            buffer.subarray(0, signature.length).equals(signature),
    );
}

export function isWebP(buffer: Buffer): boolean {
    return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).equals(WEBP_RIFF_SIGNATURE) &&
        buffer.subarray(8, 12).equals(WEBP_SIGNATURE)
    );
}

export function isPDF(buffer: Buffer): boolean {
    return (
        buffer.length >= PDF_SIGNATURE.length &&
        buffer.subarray(0, PDF_SIGNATURE.length).equals(PDF_SIGNATURE)
    );
}

export function isZIP(buffer: Buffer): boolean {
    return ZIP_SIGNATURES.some(
        (signature) =>
            buffer.length >= signature.length &&
            buffer.subarray(0, signature.length).equals(signature),
    );
}

export function isText(buffer: Buffer): boolean {
    if (buffer.length === 0) {
        return false;
    }

    const content = buffer.subarray(
        buffer.subarray(0, UTF8_BOM.length).equals(UTF8_BOM)
            ? UTF8_BOM.length
            : 0,
    );

    try {
        const decoded = new TextDecoder('utf-8', {
            fatal: true,
        }).decode(content);

        // eslint-disable-next-line no-control-regex -- reject control characters in uploaded text
        return !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/.test(
            decoded,
        );
    } catch {
        return false;
    }
}

export function isCSV(buffer: Buffer): boolean {
    if (!isText(buffer)) {
        return false;
    }

    const content = buffer.toString('utf-8').replace(/^\uFEFF/, '');
    const firstNonEmptyLine = content
        .split(/\r\n|\r|\n/)
        .find((line) => line.trim().length > 0);

    if (!firstNonEmptyLine) {
        return false;
    }

    return (
        firstNonEmptyLine.includes(',') ||
        firstNonEmptyLine.includes(';')
    );
}

export function fileContentValidation(
    input: InputFileValidation,
): void {
    const { MIMEType, FileBuffer, FileSize } = input;

    if (FileSize !== FileBuffer.length) {
        throw new AppError('File size does not match buffer size', 400);
    }

    const validators: Record<SupportedMIMEType, (buffer: Buffer) => boolean> = {
        'image/png': isPNG,
        'image/jpeg': isJPEG,
        'image/gif': isGIF,
        'image/webp': isWebP,
        'application/pdf': isPDF,
        'application/zip': isZIP,
        'text/plain': isText,
        'text/csv': isCSV,
    };

    const validator = validators[MIMEType as SupportedMIMEType];

    if (!validator) {
        throw new AppError('Unsupported MIME type', 400);
    }

    if (!validator(FileBuffer)) {
        throw new AppError('File content does not match MIME type', 400);
    }
}
