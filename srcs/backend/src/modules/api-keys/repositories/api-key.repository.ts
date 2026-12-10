import { pool } from '@/config/database';
import { createHash } from 'node:crypto';

export interface ApiKey {
    id: string;
    user_id: string;
    name: string;
    rate_limit_per_min: number;
}

export interface ApiKeyMetadata {
    id: string;
    name: string;
    last_used_at: Date | null;
    rate_limit_per_min: number;
    revoked_at: Date | null;
    created_at: Date;
}

export async function findApiKeysByUserId(userId: string): Promise<ApiKeyMetadata[]> {
    const result = await pool.query<ApiKeyMetadata>(
        `SELECT id, name, last_used_at, rate_limit_per_min, revoked_at, created_at
         FROM api_keys
         WHERE user_id = $1
         ORDER BY created_at DESC`,
        [userId]
    );

    return result.rows;
}

export async function findApiKeyByHash(hashedApiKey: string): Promise<ApiKey | null> {
    const result = await pool.query<ApiKey>(
        `SELECT
            ak.id,
            ak.user_id,
            ak.name,
            ak.rate_limit_per_min
         FROM api_keys ak
         INNER JOIN users u ON u.id = ak.user_id
         WHERE ak.key_hash = $1
         AND ak.revoked_at IS NULL
         AND u.is_active = TRUE
         LIMIT 1`,
        [hashedApiKey]
    );

    return result.rows[0] ?? null;
}

export async function updateApiKeyLastUsed(apiKeyId: string): Promise<void> {
    await pool.query(
        `UPDATE api_keys
         SET last_used_at = NOW()
         WHERE id = $1`,
        [apiKeyId]
    );
}

export async function createApiKey(
    userId: string,
    name: string,
    apiKey: string
): Promise<void> {
    if (!userId || !name || !apiKey) {
        throw new Error('Missing required arguments for creating an API key.');
    }

    const hashedApiKey = createHash('sha256')
        .update(apiKey)
        .digest('hex');

    await pool.query(
        `INSERT INTO api_keys (user_id, name, key_hash)
         VALUES ($1, $2, $3)`,
        [userId, name, hashedApiKey]
    );
}

export async function revokeApiKey(userId: string, apiKeyId: string): Promise<boolean> {
    if (!userId || !apiKeyId) {
        throw new Error('Missing required arguments for revoking an API key.');
    }

    const result = await pool.query(
        `UPDATE api_keys
         SET revoked_at = NOW()
         WHERE user_id = $1
         AND id = $2
         AND revoked_at IS NULL`,
        [userId, apiKeyId]
    );

    return result.rowCount === 1;
}