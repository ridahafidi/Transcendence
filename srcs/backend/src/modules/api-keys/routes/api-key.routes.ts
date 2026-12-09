import {Router} from 'express';
import {createApiKeyController, listApiKeysController, revokeApiKeyController} from '@/modules/api-keys/controllers/api-key.controller';
import { authenticate } from '@/modules/auth/middlewares/authenticate';


const router = Router();
router.use(authenticate);


router.post('/', authenticate, createApiKeyController);
router.get('/', authenticate, listApiKeysController);
router.delete('/:apiKeyId', authenticate, revokeApiKeyController);

export default router;
