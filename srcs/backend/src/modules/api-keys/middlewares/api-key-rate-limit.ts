import { rateLimit } from 'express-rate-limit';

export const apiKeyRateLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: (req) => req.apiKey!.rate_limit_per_min,
    keyGenerator: (req) => req.apiKey!.id,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
        res.status(429).json({
            message: 'Too many requests. Please try again later.'
        });
    }
});
