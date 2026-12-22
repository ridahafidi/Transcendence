import { z } from 'zod';
import { AppError } from '@/errors/app-error';
import type {
    InputFileValidation,
    OutputFileValidation,
} from '@/modules/files/types/file-validation.types';

import {
    MAX_FILE_SIZE,
    supportedExtensionSchema,
    extensionToMIMETypeMap,
    fileMetadataValidationSchema,
    previewableMIMETypes,
} from '@repo/contracts';

import type { SupportedMIMEType } from '@repo/contracts';

const fileBufferSchema = z.instanceof(Buffer)
    .refine(
        (buffer) => buffer.length > 0,
        'File cannot be empty',
    )
    .refine(
        (buffer) => buffer.length <= MAX_FILE_SIZE,
        'File exceeds the maximum allowed size',
    );

const fileSizeSchema = z.number()
    .int()
    .positive()
    .max(MAX_FILE_SIZE, 'File exceeds the maximum allowed size');

const inputFileValidationSchema = fileMetadataValidationSchema
    .extend({
        FileBuffer: fileBufferSchema,
        FileSize: fileSizeSchema,
    })
    .strict()
    .refine(
        (input) => input.FileSize === input.FileBuffer.length,
        {
            message: 'File size does not match buffer size',
            path: ['FileSize'],
        },
    );

function extractExtension(fileName: string): string {
    const lastDotIndex = fileName.lastIndexOf('.');

    if (
        lastDotIndex <= 0 ||
        lastDotIndex === fileName.length - 1
    ) {
        throw new AppError('Invalid file extension', 400);
    }

    return fileName.slice(lastDotIndex + 1).toLowerCase();
}

export function validateFile(
    input: InputFileValidation,
): OutputFileValidation {
    const inputResult = inputFileValidationSchema.safeParse(input);

    if (!inputResult.success) {
        throw new AppError(
            inputResult.error.issues[0]?.message ?? 'Invalid file',
            400,
        );
    }

    const validatedInput = inputResult.data;

    const extensionResult = supportedExtensionSchema.safeParse(
        extractExtension(validatedInput.originalFileName),
    );

    if (!extensionResult.success) {
        throw new AppError('Unsupported file extension', 400);
    }

    const extension = extensionResult.data;
    const expectedMIMEType = extensionToMIMETypeMap[extension];

    if (expectedMIMEType !== validatedInput.MIMEType) {
        throw new AppError(
            'MIME type does not match file extension',
            400,
        );
    }

    const previewableMIMESet = new Set<SupportedMIMEType>(
        previewableMIMETypes,
    );

    return {
        extension,
        MIMEType: expectedMIMEType,
        isPreviewable: previewableMIMESet.has(expectedMIMEType),
    };
}
