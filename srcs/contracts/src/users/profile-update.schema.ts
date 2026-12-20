import { usernameSchema } from '../identity/username.schema';
import { z } from 'zod';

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
}).strict();
//zod rejects via .strct() after middleware validation uses zod's obj it rejects and response is 200 invalid reequest keeping zod's error mangement format

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

