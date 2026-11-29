import { z } from 'zod';

export const passwordSchema = z.string({
    error: (issue) =>
        issue.input === undefined
            ? 'Password is required.'
            : 'Password must be a string.',
})
    .min(12, 'Password must be at least 12 characters long.')
    .max(128, 'Password must not exceed 128 characters.');
