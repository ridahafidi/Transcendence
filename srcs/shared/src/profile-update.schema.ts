import { z } from 'zod';
import { usernameSchema } from './username.schema';

export const profileUpdateSchema = z.object({
    username: usernameSchema.optional(),
    bio: z.string({
        error: (issue) =>
            issue.input === undefined
                ? 'Bio is required.'
                : 'Bio must be a string.',
    }).trim().max(250, 'Bio must not exceed 250 characters.').optional().nullable(),

    displayName: z.string({
        error: (issue) =>
            issue.input === undefined
                ? 'Display name is required.'
                : 'Display name must be a string.',
    }).trim().max(100, 'Display name must not exceed 100 characters.').optional().nullable(),

    badgeColor: z.string({
        error: (issue) =>
            issue.input === undefined
                ? 'Badge color is required.'
                : 'Badge color must be a string.',
    }).trim().max(7, 'Badge color must not exceed 7 characters.').regex(/^#[0-9A-Fa-f]{6}$/, 'Badge color must be a valid hex color code.').optional(),
});

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

