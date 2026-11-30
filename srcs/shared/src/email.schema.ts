import { z } from 'zod';

export const emailSchema = z.string({
    error: (issue) =>
        issue.input === undefined
            ? 'Email is required.'
            : 'Email must be a string.',
})
    .trim()
    .min(1, 'Email is required.')
    .max(255, 'Email must not exceed 255 characters.')
    .email('Please provide a valid email address.');