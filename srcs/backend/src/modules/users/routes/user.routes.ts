import { Router } from 'express';
import { authenticate } from '@/modules/auth/middlewares/authenticate';
import { getMe } from '@/modules/users/controllers/get-me.controller';
import { getUserProfileByUsername } from '@/modules/users/controllers/get-user-profile.controller';
import { updateMe } from '@/modules/users/controllers/update-me.controller';
import { validateRequest } from '@/modules/auth/middlewares/validate-request';
import { updateEmail } from '../controllers/update-email.controller';
import { updatePassword } from '@/modules/users/controllers/update-password.controller';
import {
    profileUpdateSchema,
    emailUpdateSchema,
    passwordUpdateSchema
} from '@repo/shared';
import {
    uploadAvatar,
    getAvatar,
    deleteAvatar
} from '@/modules/files/controllers/file.controller';
import { uploadAvatarMiddleware } from '@/modules/users/middlewares/upload-avatar.middleware';

const userRouter = Router();

<<<<<<< HEAD
userRouter.get('/me', authenticate, getMe);
userRouter.patch('/me', authenticate, validateRequest(profileUpdateSchema), updateMe);

userRouter.patch('/me/email', authenticate, validateRequest(emailUpdateSchema), updateEmail);
=======
userRouter.use(authenticate);

userRouter.get('/me', getMe);
userRouter.get('/users/:username', getUserProfileByUsername);
userRouter.patch('/me', validateRequest(profileUpdateSchema), updateMe);

userRouter.patch('/me/email', validateRequest(emailUpdateSchema), updateEmail);
>>>>>>> dev

userRouter.patch(
    '/me/password',
    authenticate,
    validateRequest(passwordUpdateSchema),
    updatePassword
);

userRouter.post('/me/avatar', uploadAvatarMiddleware, uploadAvatar);
userRouter.get('/me/avatar', getAvatar);
userRouter.delete('/me/avatar', deleteAvatar);

export default userRouter;