import { pool } from "@/config/database";
import { revokeAllUserRefreshTokens } from "@/modules/auth/repositories/refresh-token.repository";
import { findUserCredentialsById, updateUserEmail, updateUserPassword } from "../repositories/user.repository";
import { verifyPassword, hashPassword } from "@/modules/auth/services/password.service";
import { isPasswordCompromised } from "@/modules/auth/services/password-policy.service";
import { AppError } from '@repo/shared/errors/app-error';

export async function changeUserPassword(id: string, input: { currentPassword: string; newPassword: string }): Promise<boolean> {

    const userCredentials = await findUserCredentialsById(id);

    if (!userCredentials) {
        throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
    }

    if (userCredentials.is_active === false) {
        throw new AppError('User cannot perform this action.', 403, 'USER_INACTIVE');
    }

    const hashedpassword = userCredentials.password_hash;

    if (!hashedpassword) {
        throw new AppError('This account has authenticated via a third-party provider.', 400, 'OAUTH_ACCOUNT_PASSWORD_CHANGE_UNAVAILABLE');
    }

    const isPasswordValid = await verifyPassword(input.currentPassword, hashedpassword);

    if (!isPasswordValid) {
        throw new AppError('Current password is incorrect.', 401, 'INVALID_CURRENT_PASSWORD');
    }

    if (await isPasswordCompromised(input.newPassword)) {
        throw new AppError('The new password is compromised. Please choose a different password.', 400, 'PASSWORD_COMPROMISED');
    }

    const hashedNewPassword = await hashPassword(input.newPassword);
    let transactionStarted = false;
    const client = await pool.connect();

    try {
        await client.query('BEGIN');
        transactionStarted = true;

        const updated = await updateUserPassword(id, client, hashedNewPassword);

        if (!updated) {
            throw new AppError('Failed to update password.', 500, 'PASSWORD_UPDATE_FAILED');
        }

        await revokeAllUserRefreshTokens(client, id);

        await client.query('COMMIT');
        transactionStarted = false;

        return true;

    } catch (error) {
        if (transactionStarted) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                console.error('Error rolling back transaction:', rollbackError);
            }
        }

        throw error;

    } finally {
        client.release();
    }
}

export async function changeUserEmail(userId: string, input: { currentPassword: string; newEmail: string }): Promise<void> {
    const user = await findUserCredentialsById(userId);

    if (!user) {
        throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
    }

    if (!user.is_active) {
        throw new AppError('User cannot perform this action.', 403, 'USER_INACTIVE');
    }

    if (!user.password_hash) {
        throw new AppError('This account has authenticated via a third-party provider.', 400, 'OAUTH_ACCOUNT_EMAIL_CHANGE_UNAVAILABLE');
    }

    const passwordValid = await verifyPassword(
        input.currentPassword,
        user.password_hash,
    );

    if (!passwordValid) {
        throw new AppError('Current password is incorrect.', 401, 'INVALID_CURRENT_PASSWORD');
    }

    const newEmail = input.newEmail.trim().toLowerCase();

    if (newEmail === user.email.toLowerCase()) {
        throw new AppError('This is already your current email.', 400, 'EMAIL_UNCHANGED');
    }

    try {
        const updatedUser = await updateUserEmail(userId, newEmail);

        if (!updatedUser) {
            throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
        }

    } catch (error: unknown) {
        if (
            typeof error === 'object' &&
            error !== null &&
            'code' in error &&
            typeof error.code === 'string' &&
            error.code === '23505'
        ) {
            throw new AppError('Email is already in use.', 409, 'EMAIL_ALREADY_EXISTS');
        }

        throw error;
    }
}