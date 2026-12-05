import {Router} from 'express';
import { requireAdmin } from '../middlewares/require-admin.middleware';
import { authenticate } from '@/modules/auth/middlewares/authenticate';
import { listUsersController } from '@/modules/admin/controllers/list-users.controller';
import { getUserbyIdController } from '@/modules/admin/controllers/get-user.controller';

const adminRouter = Router();

adminRouter.use(authenticate); // all routes below this line require authentication
adminRouter.use(requireAdmin); // all routes below this line require admin privileges

// Define your admin routes here
// Example: adminRouter.get('/users', getAllUsersController);
adminRouter.get('/users', listUsersController);
adminRouter.get('/users/:id', getUserbyIdController);
export default adminRouter;