import express, { type Express, type Request, type Response } from "express";
import friendshipRoutes from '@/modules/friendships/routes/friendship.routes';
import { authenticate } from '@/modules/auth/middlewares/authenticate';
import workspaceRoutes from '@/modules/workspace/workspace.routes';
import authRoutes from '@/modules/auth/routes/auth.routes';
import { NotFoundError } from '@/errors/http-errors';
import { errorHandler } from '@/errors/error-handler';
import { sessionMiddleware } from '@/config/session';
import { pool } from '@/config/database';
import cookieParser from 'cookie-parser';
// import userRouter from "@/modules/users/routes/user.routes";

const app: Express = express();
app.use(sessionMiddleware);
app.use(express.json());
app.use(cookieParser());
app.use('/api/v1/auth', authRoutes);
// app.use('/api/v1', userRouter);
app.use('/api/v1/friendships', friendshipRoutes);


app.use('/api/v1/workspaces', workspaceRoutes);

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
  next(new NotFoundError("Route not found", "ROUTE_NOT_FOUND"));
});

app.use(errorHandler);

export default app;
