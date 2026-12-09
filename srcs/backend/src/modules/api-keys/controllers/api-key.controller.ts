import type {NextFunction, Request, Response} from 'express';
import {createApikeyService, listApiKeysService, revokeApiKeyService} from '@/modules/api-keys/services/api-key.service';

export async function createApiKeyController(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        const { name } = req.body;
        const userId = req.user?.id;

        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }

        if (typeof name !== 'string' || !name.trim()) {
            res.status(400).json({ message: 'API key name is required.' });
            return;
        }

        const { apiKey } = await createApikeyService(userId, name.trim());

        res.status(201).json({
            message: 'API key created successfully.',
            apiKey
        });
    } catch (error) {
        next(error);
    }
}

export async function listApiKeysController(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        const userId = req.user?.id;

        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }

        const apiKeys = await listApiKeysService(userId);

        res.status(200).json({
            message: 'API keys retrieved successfully.',
            apiKeys
        });
    } catch (error) {
        next(error);
    }
}

export async function revokeApiKeyController(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        const { apiKeyId } = req.params;
        const userId = req.user?.id;

        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }

        if (typeof apiKeyId !== 'string' || !/^[1-9]\d*$/.test(apiKeyId)) {
            res.status(400).json({ message: 'Invalid API key ID.' });
            return;
        }

        const success = await revokeApiKeyService(userId, apiKeyId);

        if (!success) {
            res.status(404).json({ message: 'API key not found or already revoked.' });
            return;
        }

        res.status(200).json({
            message: 'API key revoked successfully.'
        });
    } catch (error) {
        next(error);
    }
}