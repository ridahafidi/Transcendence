import express, { type Express, type Request, type Response } from "express";
import friendshipRoutes from '@/modules/friendships/routes/friendship.routes';
import { authenticate } from '@/modules/auth/middlewares/authenticate';
import workspaceRoutes from '@/modules/workspace/routes/workspace.routes';
import authRoutes from '@/modules/auth/routes/auth.routes';
import { NotFoundError } from '@/errors/http-errors';
import { errorHandler } from '@/errors/error-handler';
import { sessionMiddleware } from '@/config/session';
import cookieParser from 'cookie-parser';
import { pool } from '@/config/database';
import userRoutes from '@/modules/users/routes/user.routes';
import adminRoutes from '@/modules/admin/routes/admin-user.routes';
import apiKeyRoutes from '@/modules/api-keys/routes/api-key.routes';
import publicApiRoutes from '@/modules/api-keys/routes/public-api.routes';
import directChatRoutes from
  "@/modules/direct-chat/routes/direct-chat.routes";
import notificationRoutes from "@/modules/notifications/routes/notification.routes";
import swaggerUi from 'swagger-ui-express';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import fileRoutes from '@/modules/files/routes/file.routes';
import dashboardRoutes from '@/modules/dashboard/routes/dashboard.route';

const app: Express = express();

const openApiDocument = JSON.parse(
    readFileSync(
        fileURLToPath(new URL('./docs/openapi.json', import.meta.url)),
        'utf-8'
    )
);

app.get('/api/openapi.json', (_req: Request, res: Response) => {
    res.json(openApiDocument);
});

app.use(
    '/api/docs',
    swaggerUi.serve,
    swaggerUi.setup(openApiDocument)
);

app.set('trust proxy', 1);

app.use(sessionMiddleware);
app.use(express.json());
app.use(cookieParser());

app.use('/api/v1/auth', authRoutes);


app.use('/api/v1', userRoutes);

app.use('/api/v1/friendships', friendshipRoutes);

app.use('/api/v1/admin', adminRoutes);

app.use('/api/v1/api-keys', apiKeyRoutes);

app.use('/api/public/v1', publicApiRoutes);

app.use('/api/v1/workspaces', workspaceRoutes);

app.use('/api/v1/files', fileRoutes);

app.use('/api/v1/conversations', directChatRoutes);

app.use('/api/v1/notifications', notificationRoutes);

app.use('/api/v1/dashboard', dashboardRoutes);

app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({
        status: 'ok'
    });
});

app.get('/health/db', async (_req: Request, res: Response) => {
    try {
        const result = await pool.query('SELECT NOW()');

        res.status(200).json({
            status: 'ok',
            database: result.rows[0]
        });
    } catch (error) {
        console.error('Database health check failed:', error);

        res.status(503).json({
            status: 'error',
            database: 'unavailable'
        });
    }
});

app.get('/api/v1/test/protected', authenticate, (_req: Request, res: Response) => {
    res.json({
        message: 'You are authenticated',
        userId: _req.user?.id
    });
});

app.use((_req, _res, next) => {
    next(new NotFoundError('Route not found.', 'ROUTE_NOT_FOUND'));
});
app.use(errorHandler);

export default app;
