import { Router } from 'express';
import { apiKeyAuthenticate } from '@/modules/api-keys/middlewares/api-key-authenticate';
import { apiKeyRateLimiter } from '@/modules/api-keys/middlewares/api-key-rate-limit';
import { getPublicUserMe } from '../controllers/public-user.controller';

const router = Router();

router.use(apiKeyAuthenticate);
router.use(apiKeyRateLimiter);

router.get('/me', getPublicUserMe);

export default router;