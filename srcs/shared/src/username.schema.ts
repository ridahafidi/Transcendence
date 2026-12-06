import { z } from 'zod';

export const usernameSchema = z.string({
    error: (issue) =>
        issue.input === undefined
            ? 'Username is required.'
            : 'Username must be a string.',
})
    .trim()
    .min(3, 'Username must contain at least 3 characters.')
    .max(20, 'Username must not exceed 20 characters.')
    .regex(
        /^[a-zA-Z0-9_]+$/,
        'Username can only contain letters, numbers, and underscores.',
    );
