import { z } from 'zod';

const bufferSchema = z.custom<Buffer>(
    (value) => Buffer.isBuffer(value) && value.length > 0,
    'A non-empty Buffer is required.',
);

export const extensionSchema = z.enum(['png', 'jpg', 'jpeg'], {
    errorMap: (issue) => {
        if (issue.code === 'invalid_type') {
            return { message: 'Extension must be a string.' };
        }
        return { message: 'Only PNG, JPG, and JPEG extensions are allowed.' };
    },
});


const fileNameSchema = z.string({
    error: (issue) =>
        issue.input === undefined
            ? 'File name is required.'
            : 'File name must be a string.',
})
    .trim()
    .min(1, 'File name must not be empty.')
    .transform((fileName, ctx) => {
        const parts = fileName.split('.');

        if (parts.length !== 2) {
            ctx.addIssue({
                code: 'custom',
                message: 'Invalid filename format.',
            });
            return z.NEVER;
        }

        const [uuid, extension] = parts;

        const uuidResult = z.uuid().safeParse(uuid);
        const extensionResult = extensionSchema.safeParse(extension.toLowerCase());

        if (!uuidResult.success) {
            ctx.addIssue({
                code: 'custom',
                message: 'File name must contain a valid UUID.',
            });
        }

        if (!extensionResult.success) {
            ctx.addIssue({
                code: 'custom',
                message: 'Only PNG, JPG, and JPEG extensions are allowed.',
            });
        }

        if (!uuidResult.success || !extensionResult.success) {
            return z.NEVER;
        }

        return `${uuid}.${extensionResult.data}`;
    });

export const fileUploadSchema = z.object({
    buffer: bufferSchema,
});

export const fileReadSchema = z.object({
    fileName: fileNameSchema,
});

export type FileUploadInput = z.infer<typeof fileUploadSchema>;
export type FileReadInput = z.infer<typeof fileReadSchema>;
export type ExtensionInput = z.infer<typeof extensionSchema>;
