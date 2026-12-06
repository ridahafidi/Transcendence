import { emailSchema } from './email.schema';
import { z } from 'zod';
import { passwordSchema } from './password.schema';

export const emailUpdateSchema = z.object({
    currentPassword: passwordSchema,
    newEmail: emailSchema,
});

export type EmailUpdateInput = z.infer<typeof emailUpdateSchema>;