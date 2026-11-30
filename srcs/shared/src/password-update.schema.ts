import { z } from 'zod';
import { passwordSchema } from './password.schema';


const passwordUpdateSchema = z.object({
    currentPassword: passwordSchema,
    newPassword: passwordSchema,
});

export type PasswordUpdateInput = z.infer<typeof passwordUpdateSchema>;