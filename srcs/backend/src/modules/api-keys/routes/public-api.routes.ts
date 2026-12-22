import { Router } from 'express';
import { apiKeyAuthenticate } from '@/modules/api-keys/middlewares/api-key-authenticate';
import { apiKeyRateLimiter } from '@/modules/api-keys/middlewares/api-key-rate-limit';
import { getPublicUserMe } from '@/modules/api-keys/controllers/public-user.controller';
import { createPublicTask, deletePublicTask, getPublicTask, getPublicTasks, getPublicWorkspaces, updatePublicTask } from '@/modules/api-keys/controllers/public-resource.controller';

const router = Router();

router.use(apiKeyAuthenticate);
router.use(apiKeyRateLimiter);

router.get('/me', getPublicUserMe);
router.get("/workspaces", getPublicWorkspaces);

router.get("/tasks", getPublicTasks);
router.post("/tasks", createPublicTask);

router.get("/tasks/:taskId", getPublicTask);
router.put("/tasks/:taskId", updatePublicTask);
router.delete("/tasks/:taskId", deletePublicTask);

export default router;