import { createUser, findUserByUsernameOrEmail } from '@/modules/auth/repositories/user.repository';
import { hashPassword } from '@/modules/auth/services/password.service';
import { isPasswordCompromised } from '@/modules/auth/services/password-policy.service';
import { AppError } from '@/errors/app-error';
import { logActivity } from '@/modules/analytics/services/activity.service';

export interface RegisterInput {
    username: string;
    email: string;
    password: string;
}

function isUniqueViolation(error: unknown): boolean {
    return (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        typeof error.code === 'string' &&
        error.code === '23505'
    );
}

export async function registerUser(input: RegisterInput) {
    const username = input.username.trim();
    const email = input.email.trim().toLowerCase();
    const badgeColor = `#${Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0')}`;

    const existingUser = await findUserByUsernameOrEmail(username, email);

    if (existingUser) {
        throw new AppError(
            'Username or email already exists.',
            409,
            'USERNAME_ALREADY_EXISTS'
        );
    }

    const passwordCompromised = await isPasswordCompromised(input.password);

    if (passwordCompromised) {
        throw new AppError(
            'This password has appeared in known data breaches. Please choose a different password.',
            400,
            'PASSWORD_COMPROMISED'
        );
    }

    const passwordHash = await hashPassword(input.password);

    try {
        const user = await createUser({
            username,
            email,
            passwordHash,
            badgeColor
        });

        await logActivity({
        userId: user.id,
        action: "auth.register",
        entityType: "user",
        entityId: user.id,
        });

        return user;
    } catch (error) {
        if (isUniqueViolation(error)) {
            throw new AppError(
                'Username or email already exists.',
                409,
                'USERNAME_ALREADY_EXISTS'
            );
        }

        throw error;
    }
}