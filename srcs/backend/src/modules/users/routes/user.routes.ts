import { Router } from 'express';
import { authenticate } from '@/modules/auth/middlewares/authenticate';
import { getMe } from '@/modules/users/controllers/get-me.controller';
import { updateMe } from '@/modules/users/controllers/update-me.controller';
import { validateRequest } from '@/modules/auth/middlewares/validate-request';
import { profileUpdateSchema  } from '@repo/shared';

const userRouter = Router();

userRouter.use(authenticate); // all routes below this line require authentication

userRouter.get('/me', getMe);
userRouter.patch('/me', validateRequest(profileUpdateSchema), updateMe);

export default userRouter;