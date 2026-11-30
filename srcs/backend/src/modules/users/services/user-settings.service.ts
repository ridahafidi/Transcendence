
import { pool } from "@/config/database";
import { findUserCredentialsById, revokeAllUserRefreshTokens } from "../repositories/user.repository";
import { updateUserPassword } from "../repositories/user.repository";
import { verifyPassword, hashPassword } from "@/modules/auth/services/password.service";    
import { isPasswordCompromised } from "@/modules/auth/services/password-policy.service";

export async function changeUserPassword(id: string, input: { currentPassword: string; newPassword: string }): Promise<boolean> {

     const userCredentials = await findUserCredentialsById(id);
     if (!userCredentials) {
         throw new Error('User not found.');
     }

     if(userCredentials.isActive === false) {
         throw new Error('User account is inactive.');
     }   
     const hashedpassword = userCredentials.password_hash;
     if (!hashedpassword) {
         throw new Error('Please try using the authentication provider.');
     }
     const isPasswordValid = await verifyPassword(input.currentPassword, hashedpassword);
     if (!isPasswordValid) {
         throw new Error('Current password is incorrect.');
     }
     if (await isPasswordCompromised(input.newPassword)) {
         throw new Error('The new password is compromised. Please choose a different password.');
     }
    const hashedNewPassword = await hashPassword(input.newPassword);
    let transactionStarted = false;
     const client = await pool.connect();
     try {
        await client.query('BEGIN');
        transactionStarted = true;
        const updated = await updateUserPassword(id, client, hashedNewPassword);
         if (!updated) {
             throw new Error('Failed to update password.');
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