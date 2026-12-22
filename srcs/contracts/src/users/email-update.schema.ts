import { z } from 'zod';
import { emailSchema } from '../identity/email.schema';
import { passwordSchema } from '../identity/password.schema';

export const emailUpdateSchema = z.object({
    currentPassword: passwordSchema,
    newEmail: emailSchema,
});

export type EmailUpdateInput = z.infer<typeof emailUpdateSchema>;
