import { z } from 'zod';
import { emailSchema } from '../identity/email.schema';
import { usernameSchema } from '../identity/username.schema';
import { passwordSchema } from '../identity/password.schema';

export const registerSchema = z.object({
    username: usernameSchema,

    email: emailSchema,

    password: passwordSchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;
