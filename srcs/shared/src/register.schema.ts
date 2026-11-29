import { z } from 'zod';
import { usernameSchema } from './username.schema';
import { passwordSchema } from './password.schema';

export const registerSchema = z.object({
    username: usernameSchema,

    email: z.string({
        error: (issue) =>
            issue.input === undefined
                ? 'Email is required.'
                : 'Email must be a string.',
    })
        .trim()
        .min(1, 'Email is required.')
        .max(255, 'Email must not exceed 255 characters.')
        .email('Please provide a valid email address.'),

    password: passwordSchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;
