# Centralized Error Handling

## Overview

The backend uses centralized error handling to ensure that application errors, unexpected errors, and unknown routes return consistent JSON responses.

## Request Flow

1. **Request reaches Express**
   - Express receives the incoming request and checks the registered routes.

2. **Route or middleware executes**
   - If something goes wrong, the route or middleware can pass an error using `next(error)`.
   - Express 5 also automatically forwards errors thrown by asynchronous route handlers.

3. **Not-found middleware**
   - If no route matches the request, the `notFound` middleware creates an `AppError` with status code `404`.
   - It forwards the error to the error handler.

4. **Centralized error handler**
   - `handleError` receives the error.
   - If it is an `AppError`, it uses its status code and message.
   - Otherwise, it treats it as an unexpected server error and returns a generic `500` response.
   - Unexpected errors are logged on the server.

5. **JSON response**
   - The client receives a consistent response format.

## Error Flow

```text
Incoming Request
       |
       v
  Express Router
       |
       v
 Route / Middleware
       |
       +------ Success ------> Normal Response
       |
       +------ Error --------> next(error)
       |                           |
       |                           v
       |                    handleError
       |
       +------ No Route ------> notFound
                                    |
                                    v
                                next(error)
                                    |
                                    v
                               handleError
                                    |
                                    v
                              JSON Response
```

## Shared Components

| Component | Responsibility |
|---|---|
| `AppError` | Represents application errors with an HTTP status code. |
| `notFound` | Handles requests that do not match any registered route. |
| `handleError` | Handles all forwarded errors and sends the appropriate response. |

These components live in the shared package under `shared/errors/` and are imported by the backend.

## Example Responses

**Application error (401)**

```json
{
  "message": "Invalid credentials"
}
```

**Unknown route (404)**

```json
{
  "message": "Route not found"
}
```

**Unexpected server error (500)**

```json
{
  "message": "Internal Server Error"
}
```

## Middleware Registration Order

The order in `app.ts` is important:

1. Register application routes.
2. Register `notFound`.
3. Register `handleError` last.

This ensures unmatched requests become 404 errors and all forwarded errors reach the centralized error handler.