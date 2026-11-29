# BE-03.1 — User Profile Management

**Status:** Completed and tested  
**Backend:** Node.js · Express.js · TypeScript · PostgreSQL  
**Architecture:** Router → Controller → Service → Repository

## 1. Overview

BE-03.1 implements authenticated user profile retrieval and profile updates.

Users can retrieve their own profile and update selected profile fields. The implementation includes request validation, input normalization, duplicate username handling, and authentication enforcement.

The API follows the project's conventions:
- Database fields use `snake_case`.
- API response fields use `camelCase`.
- User IDs are represented as strings because PostgreSQL `BIGINT` values are returned as strings by `pg`.
- Business logic is separated from HTTP handling and database queries.

## 2. API Endpoints

All endpoints are mounted under `/api/v1`.

| Method | Endpoint | Description | Authentication |
|---|---|---|---|
| GET | `/api/v1/me` | Retrieve the authenticated user's profile | Required |
| PATCH | `/api/v1/me` | Update the authenticated user's profile | Required |

Authentication is handled through the existing JWT access-token cookie (`access_token`).

### GET `/api/v1/me`

Returns the authenticated user's private profile.

Example response:

```json
{
  "id": "2",
  "username": "user1",
  "email": "user1@transcendence.local",
  "displayName": "Rida Test",
  "globalRole": "USER",
  "createdAt": "2026-11-29T17:01:00.112Z",
  "badgeColor": "#3366FF",
  "bio": "Testing my profile",
  "avatarFileId": null,
  "isActive": true
}
```

### PATCH `/api/v1/me`

Updates one or more supported profile fields.

Supported fields:

| Field | Type | Rules |
|---|---|---|
| `username` | string | Validated using the existing username schema |
| `displayName` | string or null | Maximum 100 characters |
| `bio` | string or null | Maximum 250 characters |
| `badgeColor` | string | Hex color format, e.g. `#3366FF` |

Example request:

```json
{
  "displayName": "My New Display Name",
  "bio": "Backend developer",
  "badgeColor": "#3366FF"
}
```

Fields not included in the request remain unchanged.

## 3. Important Update Behavior

The implementation distinguishes between an omitted field and an explicitly provided `null`.

| Input | Behavior |
|---|---|
| Field omitted | Keep existing value |
| `bio: null` | Clear bio in the database |
| `bio: ""` | Normalize to `null` |
| `bio: "   "` | Normalize to `null` |
| `displayName: null` | Clear display name |
| `displayName: ""` | Normalize to `null` |
| `displayName: "   "` | Normalize to `null` |
| Empty `{}` | Reject with HTTP 400 |

When `displayName` is null, the frontend can display the username as the fallback.

## 4. Architecture and Changed Components

The implementation follows the existing layered backend structure.

```text
Request
  |
  v
user.routes.ts
  |
  | authenticate
  | validateRequest
  v
Controller
  |
  v
Service
  |
  v
Repository
  |
  v
PostgreSQL
```

### Repository

**File:** `src/modules/users/repositories/user.repository.ts`

Responsibilities:
- Defines the profile data interfaces.
- Retrieves user profile information from PostgreSQL.
- Updates profile fields.
- Uses conditional SQL updates so omitted fields remain unchanged.

The update query uses `CASE WHEN` conditions to distinguish fields that were provided from fields that were omitted.

### Service

**File:** `src/modules/users/services/user.service.ts`

Responsibilities:
- Checks that the user exists and is active.
- Rejects empty update requests.
- Normalizes `bio` and `display_name`.
- Delegates database operations to the repository.

### Controllers

**Files:**
- `src/modules/users/controllers/get-me.controller.ts`
- `src/modules/users/controllers/update-me.controller.ts`

Responsibilities:
- Read the authenticated user's ID from the request.
- Call the service layer.
- Construct the API response explicitly.
- Return appropriate HTTP status codes.
- Handle duplicate username conflicts.

The API does not expose the complete database row directly.

### Routes and Middleware

**File:** `src/modules/users/routes/user.routes.ts`

The router applies authentication to all routes:

```ts
userRouter.use(authenticate);
```

The update route also uses request validation:

```ts
userRouter.patch(
  '/me',
  validateRequest(profileUpdateSchema),
  updateMe
);
```

### Shared Validation Schema

**File:** `shared/src/profile-update.schema.ts`

The shared package provides:
- `profileUpdateSchema`
- `ProfileUpdateInput`

The schema validates the request before it reaches the controller.

The schema is exported through `shared/src/index.ts`, allowing the backend to import the shared validation contract.

## 5. Security and Data Boundaries

The profile endpoint only allows users to update their own profile.

The following fields are deliberately excluded from profile updates:

- `email`
- `password`
- `avatarFileId`
- `globalRole`
- `isActive`

These fields have separate responsibilities and should not be modified through the profile endpoint.

The private profile response includes account information such as email and global role. This endpoint is authenticated and returns the current user's own data.

## 6. Test Results

The implementation was tested using a curl-based test script.

| Test | Expected result | Actual result |
|---|---|---|
| Login | Successful authentication | PASS |
| Capture access token | Token available | PASS |
| GET `/api/v1/me` | HTTP 200 | PASS |
| PATCH with empty `{}` | HTTP 400 | PASS |
| PATCH with invalid badge color | HTTP 400 | PASS |
| PATCH with whitespace-only bio | HTTP 200, bio becomes null | PASS |
| PATCH with `bio: null` | HTTP 200, bio becomes null | PASS |
| PATCH with duplicate username | HTTP 409 | PASS |
| GET `/api/v1/me` without authentication | HTTP 401 | PASS |

**Result: All 9 test scenarios passed.**

### Example error responses

Empty update:

```json
{
  "message": "At least one profile field must be provided."
}
```

Duplicate username:

```json
{
  "message": "Username already exists."
}
```

Unauthenticated request:

```json
{
  "message": "Authentication required"
}
```

Invalid badge color returns HTTP 400 with validation details from the shared schema.

## 7. Final Result

BE-03.1 provides a working authenticated user profile API.

Completed functionality:
- Retrieve the current user's profile.
- Update username.
- Update display name.
- Update bio.
- Update badge color.
- Validate incoming requests using the shared Zod schema.
- Normalize empty optional text fields.
- Preserve omitted fields.
- Reject empty update requests.
- Handle duplicate usernames.
- Enforce authentication.

**Verification:** All 9 curl test scenarios passed.

**Next backend task:** BE-03.2 — User Settings, handled separately from profile management.

---

*This report documents the implemented BE-03.1 behavior and the test results obtained during development.*