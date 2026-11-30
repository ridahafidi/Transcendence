import { z } from 'zod';
import { passwordSchema } from './password.schema';


export const passwordUpdateSchema = z.object({
    currentPassword: passwordSchema,
    newPassword: passwordSchema,
});

export type passwordUpdateInput = z.infer<typeof passwordUpdateSchema>;