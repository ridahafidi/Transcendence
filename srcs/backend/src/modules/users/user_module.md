# Users Module Documentation

## 1. Overview

The Users module manages authenticated user profile information and account settings.

It supports:

- Retrieving the authenticated user's profile.
- Updating profile information.
- Changing the user's email address.
- Changing the user's password.
- Managing the user's avatar through the Files module.

The module follows the backend architecture:

**Route → Middleware → Controller → Service → Repository → PostgreSQL**

## 2. API Endpoints

Base path: `/api/v1`

All endpoints in this module require authentication.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/me` | Retrieve current user's profile |
| GET | `/api/v1/users/:username` | Retrieve another user's public profile |
| PATCH | `/api/v1/me` | Update profile information |
| PATCH | `/api/v1/me/email` | Update email address |
| PATCH | `/api/v1/me/password` | Update password |
| POST | `/api/v1/me/avatar` | Upload or replace avatar |
| GET | `/api/v1/me/avatar` | Retrieve avatar |
| DELETE | `/api/v1/me/avatar` | Delete avatar |

Avatar endpoints are implemented by the Files module.

## 3. Authentication and Authorization

The user router applies authentication middleware to all routes:

`userRouter.use(authenticate)`

The authenticated user's ID is obtained from:

`req.user.id`

Users can only access and modify their own account information.

The API does not accept a user ID from the request body to determine which account should be modified.

## 4. Retrieve User Profile

`GET /api/v1/me`

Returns the authenticated user's profile.

Example response:

```json
{
  "id": "2",
  "username": "user1",
  "email": "user1@transcendence.local",
  "displayName": "Rida Test",
  "globalRole": "USER",
  "createdAt": "2026-11-30T05:21:51.630Z",
  "badgeColor": "#00FF00",
  "bio": "Testing my profile",
  "avatarFileId": null,
  "isActive": true
}
```

The response contains public profile and account information, not password hashes or authentication secrets.

Successful response: `200 OK`.

## 5. Retrieve Another User's Profile

`GET /api/v1/users/:username`

Returns the profile of an active user. The endpoint requires authentication and
returns public profile fields only; it does not expose the user's email or
account status.

The response includes the user ID, username, display name, global role, creation
date, badge color, bio, and avatar file ID.

Successful response: `200 OK`. An unknown or inactive username returns
`404 Not Found`.

## 6. Update User Profile

`PATCH /api/v1/me`

Updates editable profile information.

The request is validated using the shared `profileUpdateSchema`.

The fields supported depend on the shared schema and current controller implementation.

Typical profile information includes:

- Display name.
- Username.
- Bio.
- Badge color.

The authenticated user's ID determines which database record is updated.

Successful response: `200 OK`.

Invalid request data returns `400 Bad Request`.

## 7. Update Email Address

`PATCH /api/v1/me/email`

Changes the authenticated user's email address.

The request is validated using:

`emailUpdateSchema`

The service is responsible for applying the email update through the repository.

The database's unique email constraint prevents duplicate email addresses.

Successful response: `200 OK`.

An email address already associated with another account must be rejected.

## 8. Update Password

`PATCH /api/v1/me/password`

Changes the authenticated user's password.

The request is validated using:

`passwordUpdateSchema`

The password must be processed using the project's password-hashing mechanism before it is stored.

The database must never store plaintext passwords.

Successful response: `200 OK`.

Invalid input returns `400 Bad Request`.

## 9. Request Validation

The Users module uses the shared validation middleware:

`validateRequest()`

Validation schemas are imported from `@repo/contracts`:

- `profileUpdateSchema`
- `emailUpdateSchema`
- `passwordUpdateSchema`

This keeps request validation consistent between the backend and other project components that use the shared package.

## 10. Database Responsibilities

The Users module interacts with PostgreSQL through its repository layer.

Its database responsibilities include:

- Retrieving user information.
- Updating profile fields.
- Updating email addresses.
- Updating password hashes.
- Maintaining user account information.

The `users` table stores account and profile information.

The avatar relationship is maintained using `avatar_file_id`, which references the `files` table and is managed by the Files module.

## 11. Error Handling

The module uses the shared application error-handling system.

Expected HTTP responses:

| Situation | HTTP status |
|---|---|
| Unauthenticated request | 401 |
| Invalid request data | 400 |
| User not found | 404 |
| Email already in use | 409 |
| Unexpected server/database failure | 500 |

Exact responses depend on the controller and shared error middleware implementation.

## 12. Tests

The Users module should be tested at the following levels.

### Controller/API tests

- Retrieve authenticated user profile.
- Reject unauthenticated requests.
- Update profile information.
- Reject invalid profile data.
- Update email address.
- Reject duplicate email addresses.
- Update password.
- Reject invalid password input.

### Repository integration tests

- Find user by ID.
- Update profile information.
- Update email.
- Update password hash.
- Verify database constraints.
- Verify transaction rollback where applicable.

### TypeScript check

Run:

`npm run check`

## 13. Dependencies

The Users module relies on:

- `express`: HTTP routing and request handling.
- `pg`: PostgreSQL database access.
- `@repo/contracts`: shared validation schemas.
- Existing authentication middleware.
- Shared application error middleware.

## 14. Current Scope

The Users module currently focuses on profile and account management.

It does not include:

- Two-factor authentication.
- Password reset by email.
- Email delivery or verification workflows.
- Social account linking.
- Account recovery workflows.

