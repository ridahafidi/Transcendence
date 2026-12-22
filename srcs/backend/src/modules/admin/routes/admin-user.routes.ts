import {Router} from 'express';
import { requireAdmin } from '../middlewares/require-admin.middleware';
import { authenticate } from '@/modules/auth/middlewares/authenticate';
import { listUsersController } from '@/modules/admin/controllers/list-users.controller';
import { getUserbyIdController } from '@/modules/admin/controllers/get-user.controller';
import { createAdminUserController } from '@/modules/admin/controllers/create-user.controller';
import { updateUserRoleController } from '@/modules/admin/controllers/update-role.controller';
import { updateAdminUserController } from '@/modules/admin/controllers/update-user.controller';
import { deactivateAdminUserController } from '@/modules/admin/controllers/deactivate-user.controller';
import { enableAdminUserController } from '@/modules/admin/controllers/enable-user.controller';

const adminRouter = Router();

adminRouter.use(authenticate); // all routes below this line require authentication
adminRouter.use(requireAdmin); // all routes below this line require admin privileges

// Define your admin routes here
// Example: adminRouter.get('/users', getAllUsersController);
adminRouter.get('/users', listUsersController);
adminRouter.get('/users/:id', getUserbyIdController);
adminRouter.post('/users', createAdminUserController);
adminRouter.patch('/users/:id', updateAdminUserController);
adminRouter.patch('/users/:id/role', updateUserRoleController);
adminRouter.delete('/users/:id', deactivateAdminUserController); 
adminRouter.patch('/users/:id/enable', enableAdminUserController);
export default adminRouter;