import type { NextFunction, Request, Response } from 'express';
import {
    authenticateApiKeyService,
    markApiKeyAsUsedService
} from '@/modules/api-keys/services/api-key.service';


export async function apiKeyAuthenticate(req: Request, res: Response, next: NextFunction): Promise<void> {

    try {
        const apiKey = req.header('x-api-key');

        if (!apiKey || !apiKey.trim()) {
            res.status(401).json({ message: 'API key is required.' });
            return;
        }

        const apiKeyRecord = await authenticateApiKeyService(apiKey);

        if (!apiKeyRecord) {
            res.status(401).json({ message: 'Invalid API key.' });
            return;
        }

        // Mark the API key as used
        await markApiKeyAsUsedService(apiKeyRecord.id);

        // Attach the API key info to the request object for further use
        req.apiKey = {
            id: apiKeyRecord.id,
            user_id: apiKeyRecord.user_id,
            name: apiKeyRecord.name,
            rate_limit_per_min: apiKeyRecord.rate_limit_per_min
        };

        next();
    } catch (error) {
        next(error);
    }
}