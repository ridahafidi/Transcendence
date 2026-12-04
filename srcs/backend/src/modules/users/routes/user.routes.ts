import { Router } from 'express';
import { authenticate } from '@/modules/auth/middlewares/authenticate';
import { getMe } from '@/modules/users/controllers/get-me.controller';
import { updateMe } from '@/modules/users/controllers/update-me.controller';
import { validateRequest } from '@/modules/auth/middlewares/validate-request';
import { updateEmail } from '../controllers/update-email.controller';
import { updatePassword } from '@/modules/users/controllers/update-password.controller';
import {
    profileUpdateSchema,
    emailUpdateSchema,
    passwordUpdateSchema
} from '@repo/shared';
const userRouter = Router();

userRouter.get('/me', authenticate, getMe);
userRouter.patch('/me', authenticate, validateRequest(profileUpdateSchema), updateMe);

userRouter.patch('/me/email', authenticate, validateRequest(emailUpdateSchema), updateEmail);

userRouter.patch(
    '/me/password',
    authenticate,
    validateRequest(passwordUpdateSchema),
    updatePassword
);

export default userRouter;