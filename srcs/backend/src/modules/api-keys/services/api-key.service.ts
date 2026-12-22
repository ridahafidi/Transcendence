import { createHash, randomBytes } from 'node:crypto';
import {
    createApiKey,
    findApiKeyByHash,
    findApiKeysByUserId,
    revokeApiKey,
    updateApiKeyLastUsed,
    type ApiKey,
    type ApiKeyMetadata
} from '@/modules/api-keys/repositories/api-key.repository';


export function generateApiKey(): string {
    return `nexa_${randomBytes(32).toString('hex')}`;
}

export async function createApikeyService(
    userId: string,
    name: string
): Promise<{ apiKey: string }> {

    const apiKey = generateApiKey();

    await createApiKey(userId, name, apiKey);

    return { apiKey };
}

export async function listApiKeysService(userId: string): Promise<ApiKeyMetadata[]> {
    return findApiKeysByUserId(userId);
}

export async function revokeApiKeyService(userId: string, apiKeyId: string): Promise<boolean> {
    return revokeApiKey(userId, apiKeyId);
}

export async function authenticateApiKeyService(apiKey: string): Promise<ApiKey | null> {
    const hashedApiKey = createHash('sha256').update(apiKey).digest('hex');
    return findApiKeyByHash(hashedApiKey);
}

export async function markApiKeyAsUsedService(apiKeyId: string): Promise<void> {
    return updateApiKeyLastUsed(apiKeyId);
}