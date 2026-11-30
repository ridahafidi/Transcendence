import { emailSchema } from './email.schema';
import { z } from 'zod';
import { passwordSchema } from './password.schema';

export const EmailUpdateSchema = z.object({
    currentPassword: passwordSchema,
    newEmail: emailSchema,
});

export type EmailUpdateInput = z.infer<typeof EmailUpdateSchema>;