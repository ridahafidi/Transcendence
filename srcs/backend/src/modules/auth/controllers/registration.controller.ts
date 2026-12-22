import type { Request, Response, NextFunction } from 'express';
import { signAccessToken } from '@/modules/auth/services/jwt.service';
import { createRefreshSession } from '@/modules/auth/services/refresh-token.service';
import { registerUser } from '@/modules/auth/services/registration.service';
import { setAuthCookies } from '@/modules/auth/utils/auth-cookies';
import type { RegisterInput } from '@repo/contracts';

export async function register(
    req: Request<unknown, unknown, RegisterInput>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const user = await registerUser(req.body);

        const refreshSession = await createRefreshSession({
            userId: user.id,
            rememberMe: false
        });

        const accessToken = await signAccessToken(user.id);

        setAuthCookies(res, accessToken, refreshSession.token, refreshSession.expiresAt);

        res.status(201).json({
            message: 'Account created successfully.',
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                displayName: user.display_name,
                globalRole: user.global_role,
                createdAt: user.created_at
            }
        });
    } catch (error) {
        next(error);
    }
}
