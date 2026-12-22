# Backend error management

`AppError` and its HTTP-specific subclasses in this directory are the backend's
single application-error contract. Services should throw these errors; route
handlers should forward unexpected errors to Express with `next(error)`.

The final `errorHandler` middleware serializes application errors as:

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Resource not found"
  }
}
```

Unknown errors are logged and returned as a generic `500` response. The app
registers its not-found error and then `errorHandler` after all routes.
