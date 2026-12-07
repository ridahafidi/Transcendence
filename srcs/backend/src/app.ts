import { sessionMiddleware } from '@/config/session';
import authRoutes from '@/modules/auth/routes/auth.routes';
import cookieParser from 'cookie-parser';
import express, { type Express, type Request, type Response } from 'express';
import { pool } from '@/config/database';
import { authenticate } from '@/modules/auth/middlewares/authenticate';
import userRoutes from '@/modules/users/routes/user.routes';
import { handleError } from '@repo/shared/errors/error.middleware';
import { notFound } from '@repo/shared/errors/not-found.middleware';
import { AppError } from '@repo/shared/errors/app-error';
import friendshipRoutes from '@/modules/friendships/routes/friendship.routes';
import adminRoutes from '@/modules/admin/routes/admin-user.routes';
import apiKeyRoutes from '@/modules/api-keys/routes/api-key.routes';
import publicApiRoutes from '@/modules/api-keys/routes/public-api.routes';

const app: Express = express();
app.use(sessionMiddleware);
app.use(express.json());
app.use(cookieParser());

app.use('/api/v1/auth', authRoutes);

app.use('/api/v1', userRoutes);

app.use('/api/v1/friendships', friendshipRoutes);

app.use('/api/v1/admin', adminRoutes);

app.use('/api/v1/api-keys', apiKeyRoutes);

app.use('/api/public/v1', publicApiRoutes);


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

app.get('/api/v1/test/protected', authenticate, (req, res) => {
    res.json({
        message: 'You are authenticated',
        userId: req.user?.id
    });
});

app.get('/__test/errors/app-error', (_req, _res) => {
    throw new AppError('Invalid credentials', 401);
});

app.get('/__test/errors/server-error', (_req, _res) => {
    throw new Error('This is a server error');
});

app.use(notFound);
app.use(handleError);



export default app;
