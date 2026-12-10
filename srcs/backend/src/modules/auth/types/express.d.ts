declare global {
    namespace Express {
        interface Request {
            user?: {
                id: string;
            };
            apiKey?: {
                id: string;
                user_id: string;
                name: string;
                rate_limit_per_min: number;
            };
        }
    }
}

export {};