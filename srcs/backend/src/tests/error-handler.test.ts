import assert from 'node:assert/strict';
import test from 'node:test';
import { AppError } from '@/errors/app-error';
import { NotFoundError } from '@/errors/http-errors';
import { errorHandler } from '@/errors/error-handler';

interface MockResponse {
    headersSent: boolean;
    statusCode: number;
    body: unknown;
    status(statusCode: number): this;
    json(body: unknown): this;
}

function createResponse(headersSent = false): MockResponse {
    return {
        headersSent,
        statusCode: 0,
        body: undefined,
        status(statusCode) {
            this.statusCode = statusCode;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        }
    };
}

test('serializes backend application errors with their status and code', () => {
    const response = createResponse();
    const error = new NotFoundError('User not found.', 'USER_NOT_FOUND');

    errorHandler(error, {}, response, () => {});

    assert.ok(error instanceof AppError);
    assert.equal(response.statusCode, 404);
    assert.deepEqual(response.body, {
        error: {
            code: 'USER_NOT_FOUND',
            message: 'User not found.'
        }
    });
});

test('uses the status-derived code when an application error has no explicit code', () => {
    const response = createResponse();

    errorHandler(new AppError('Invalid input.', 400), {}, response, () => {});

    assert.equal(response.statusCode, 400);
    assert.deepEqual(response.body, {
        error: {
            code: 'BAD_REQUEST',
            message: 'Invalid input.'
        }
    });
});

test('hides unexpected error details and logs the error', () => {
    const response = createResponse();
    const error = new Error('database connection detail');
    const originalConsoleError = console.error;
    const logged: unknown[][] = [];

    console.error = (...args: unknown[]) => {
        logged.push(args);
    };

    try {
        errorHandler(error, {}, response, () => {});
    } finally {
        console.error = originalConsoleError;
    }

    assert.equal(response.statusCode, 500);
    assert.deepEqual(response.body, {
        error: {
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Internal Server Error'
        }
    });
    assert.equal(logged.length, 1);
    assert.equal(logged[0][1], error);
});

test('forwards errors when response headers have already been sent', () => {
    const response = createResponse(true);
    const error = new Error('late failure');
    let forwarded: unknown;

    errorHandler(error, {}, response, (forwardedError?: unknown) => {
        forwarded = forwardedError;
    });

    assert.equal(forwarded, error);
    assert.equal(response.statusCode, 0);
    assert.equal(response.body, undefined);
});
