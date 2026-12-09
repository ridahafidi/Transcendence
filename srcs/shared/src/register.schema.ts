import { z } from 'zod';
import { usernameSchema } from './username.schema';
import { passwordSchema } from './password.schema';
import { emailSchema } from './email.schema';

export const registerSchema = z.object({
    username: usernameSchema,

    email: emailSchema,

    password: passwordSchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;
