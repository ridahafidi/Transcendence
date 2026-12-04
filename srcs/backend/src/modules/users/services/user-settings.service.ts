
import { pool } from "@/config/database";
import { findUserCredentialsById, revokeAllUserRefreshTokens, updateUserEmail } from "../repositories/user.repository";
import { updateUserPassword } from "../repositories/user.repository";
import { verifyPassword, hashPassword } from "@/modules/auth/services/password.service";    
import { isPasswordCompromised } from "@/modules/auth/services/password-policy.service";
import { AppError } from '@repo/shared/errors/app-error';

export async function changeUserPassword(id: string, input: { currentPassword: string; newPassword: string }): Promise<boolean> {

     const userCredentials = await findUserCredentialsById(id);
     if (!userCredentials) {
         throw new AppError('User not found.');
     }

     if(userCredentials.isActive === false) {
         throw new AppError('User account is inactive.');
     }   
     const hashedpassword = userCredentials.password_hash;
     if (!hashedpassword) {
         throw new AppError('Please try using the authentication provider.');
     }
     const isPasswordValid = await verifyPassword(input.currentPassword, hashedpassword);
     if (!isPasswordValid) {
         throw new AppError('Current password is incorrect.');
     }
     if (await isPasswordCompromised(input.newPassword)) {
         throw new AppError('The new password is compromised. Please choose a different password.');
     }
    const hashedNewPassword = await hashPassword(input.newPassword);
    let transactionStarted = false;
     const client = await pool.connect();
     try {
        await client.query('BEGIN');
        transactionStarted = true;
        const updated = await updateUserPassword(id, client, hashedNewPassword);
         if (!updated) {
             throw new AppError('Failed to update password.');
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

export async function changeUserEmail(
    userId: string,
    input: { currentPassword: string; newEmail: string },
): Promise<void> {
    const user = await findUserCredentialsById(userId);

    if (!user) {
        throw new AppError('User not found', 404);
    }
    if (!user.password_hash) {
        throw new AppError('This account has no local password', 400);
    }
    const passwordValid = await verifyPassword(
        input.currentPassword,
        user.password_hash,
    );

    if (!passwordValid) {
        throw new AppError('Current password is incorrect', 401);
    }

    const newEmail = input.newEmail.trim().toLowerCase();

    if (newEmail === user.email.toLowerCase()) {
        throw new AppError('This is already your current email', 400);
    }

    try {
        const updatedUser = await updateUserEmail(userId, newEmail);

        if (!updatedUser) {
            throw new AppError('User not found', 404);
        }
    } catch (error: unknown) {
        if (
            typeof error === 'object' &&
            error !== null &&
            'code' in error &&
            error.code === '23505'
        ) {
            throw new AppError('Email is already in use', 409);
        }

        throw error;
    }
}
