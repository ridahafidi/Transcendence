import { Router } from 'express';
import { start42OAuth, handle42Callback } from '@/modules/auth/controllers/auth.controller';
import { refreshAccessToken, logout } from '@/modules/auth/controllers/session.controller';
import { register } from '@/modules/auth/controllers/registration.controller';
import { login } from '@/modules/auth/controllers/login.controller';
import { validateRequest } from '@/modules/auth/middlewares/validate-request';
import { registerSchema, loginSchema } from '@repo/contracts';

const router = Router();

router.get('/42', start42OAuth);
router.get('/42/callback', handle42Callback);
router.post('/refresh', refreshAccessToken);
router.post('/logout', logout);
router.post('/register', validateRequest(registerSchema), register);
router.post('/login', validateRequest(loginSchema), login);

export default router;