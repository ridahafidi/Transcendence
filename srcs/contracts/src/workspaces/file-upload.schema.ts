
import { z } from 'zod';
export const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MiB

// Only extensions explicitly approved for uploads.
export const supportedExtensionSchema = z.enum([
    'jpg',
    'jpeg',
    'png',
    'gif',
    'webp',
    'pdf',
    'txt',
    'csv',
    'zip',
]);

export type SupportedExtension = z.infer<typeof supportedExtensionSchema>;

const storedFileNameSchema = z.string()
    .trim()
    .min(1, 'File name cannot be empty')
    .max(255, 'File name is too long')
    .regex(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|gif|webp|pdf|txt|csv|zip)$/i,
        'Invalid stored file name',
    );

export const generalFileReadSchema = z.object({
    fileName: storedFileNameSchema,
});

// MIME types accepted by the backend.
export const MIMETypeSchema = z.enum([
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf',
    'text/plain',
    'text/csv',
    'application/zip',
]);

export type SupportedMIMEType = z.infer<typeof MIMETypeSchema>;

// Each accepted extension maps to exactly one MIME type.
export const extensionToMIMETypeMap = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    pdf: 'application/pdf',
    txt: 'text/plain',
    csv: 'text/csv',
    zip: 'application/zip',
} satisfies Record<SupportedExtension, SupportedMIMEType>;

// Formats that can be previewed by the frontend.
export const previewableMIMETypes = [
    'image/png',
    'image/jpeg',
    'image/gif',
    'image/webp',
    'application/pdf',
] as const satisfies readonly SupportedMIMEType[];

// Validate the original filename.
export const fileNameSchema = z.string()
    .trim()
    .min(1, 'Filename cannot be empty')
    .max(255, 'Filename is too long')
    .refine(
        (name) => !/[\\/]/.test(name),
        'Filename cannot contain path separators',
    )
    .refine(
        // eslint-disable-next-line no-control-regex -- reject control characters in filenames
        (name) => !/[\u0000-\u001F]/.test(name),
        'Filename contains invalid characters',
    );

// Normalize MIME type before validating it.
export const normalizedMIMETypeSchema = z.string()
    .trim()
    .toLowerCase()
    .pipe(MIMETypeSchema);

// Validate upload metadata.
export const fileMetadataValidationSchema = z.object({
    originalFileName: fileNameSchema,
    MIMEType: normalizedMIMETypeSchema,
}).strict();
