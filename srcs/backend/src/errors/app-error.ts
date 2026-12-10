export class AppError extends Error {
    readonly statusCode: number;
    readonly code: string;

    constructor(message: string, statusCode = 500, code?: string) {
        super(message);
        this.name = new.target.name;
        this.statusCode = statusCode;
        this.code = code ?? defaultCodeForStatus(statusCode);
        Object.setPrototypeOf(this, new.target.prototype);
    }
}

function defaultCodeForStatus(statusCode: number): string {
    switch (statusCode) {
        case 400:
            return 'BAD_REQUEST';
        case 401:
            return 'UNAUTHORIZED';
        case 403:
            return 'FORBIDDEN';
        case 404:
            return 'NOT_FOUND';
        case 409:
            return 'CONFLICT';
        case 422:
            return 'UNPROCESSABLE_ENTITY';
        case 429:
            return 'TOO_MANY_REQUESTS';
        case 503:
            return 'SERVICE_UNAVAILABLE';
        default:
            return statusCode >= 500 ? 'INTERNAL_SERVER_ERROR' : 'HTTP_ERROR';
    }
}