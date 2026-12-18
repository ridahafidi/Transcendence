# Admin User Management — Frontend Integration Guide

## 1. Overview

The Admin User Management module provides administrators with endpoints to manage platform users.

Implemented features:

- Retrieve all users with pagination.
- Retrieve an individual user by ID.
- Create new users.
- Update user information.
- Deactivate users (soft deletion).
- Protect administrative operations through authentication and global-role authorization.
- Prevent administrators from deactivating their own accounts.
- Prevent deactivation of the last active administrator.

**Base API URL:**

```text
/api/v1/admin
```

All endpoints require an authenticated administrator.

---

## 2. Endpoints — Quick Reference

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/admin/users` | Retrieve all users |
| GET | `/api/v1/admin/users/:id` | Retrieve a user by ID |
| POST | `/api/v1/admin/users` | Create a user |
| PATCH | `/api/v1/admin/users/:id` | Update username or email |
| DELETE | `/api/v1/admin/users/:id` | Deactivate a user |
| PATCH | `/api/v1/admin/users/:id/enable` | Enable a user |

### Authentication

All endpoints require:

- A valid authenticated session.
- A user with `global_role = ADMIN`.

The backend uses the existing authentication mechanism, including the authentication cookie.

Unauthenticated requests are rejected with `401 Unauthorized`.

Authenticated users without administrator privileges are rejected with `403 Forbidden`.

---

## 3. Endpoint Details

### 3.1 Retrieve All Users

**GET** `/api/v1/admin/users`

Retrieves the list of registered users.

Query parameters:

| Parameter | Type | Default | Description |
|---|---|---|---|
| `page` | number | 1 | Page number |
| `limit` | number | 20 | Number of users per page |

Maximum limit: `100`.

Example:

```http
GET /api/v1/admin/users?page=1&limit=20
```

Example response:

```json
{
  "message": "Users retrieved successfully.",
  "users": [
    {
      "id": "1",
      "username": "admin",
      "email": "admin@transcendence.local",
      "display_name": null,
      "is_active": true,
      "global_role": "ADMIN",
      "created_at": "2026-12-04T22:43:16.390Z",
      "updated_at": "2026-12-04T22:43:16.390Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 4,
    "totalPages": 1
  }
}
```

The `users` array contains the user records. Pagination metadata is returned alongside it.

### 3.2 Retrieve User by ID

**GET** `/api/v1/admin/users/:id`

Retrieves an individual user.

Example:

```http
GET /api/v1/admin/users/3
```

Example response:

```json
{
  "message": "User retrieved successfully.",
  "user": {
    "id": "3",
    "username": "user2",
    "email": "user2@transcendence.local",
    "display_name": null,
    "is_active": true,
    "global_role": "USER",
    "created_at": "2026-12-04T22:43:16.390Z",
    "updated_at": "2026-12-04T22:43:16.390Z"
  }
}
```

Possible response:

- `200 OK` — User retrieved.
- `404 Not Found` — User does not exist.

### 3.3 Create User

**POST** `/api/v1/admin/users`

Creates a new platform user.

Request body:

```json
{
  "username": "newuser",
  "email": "newuser@example.com",
  "password": "StrongPassword123!"
}
```

Example response:

```json
{
  "id": "5",
  "username": "newuser",
  "email": "newuser@example.com",
  "display_name": null,
  "global_role": "USER",
  "created_at": "2026-12-05T20:00:00.000Z",
  "badge_color": "#AABBCC"
}
```

Important:

- Newly created users receive the `USER` global role.
- Passwords are hashed using the existing Argon2 authentication implementation.
- Existing registration password-compromise checks are reused.
- Username and email uniqueness is enforced.
- Creating a user does not automatically grant administrator privileges.

Possible errors:

- `400 Bad Request` — Invalid or compromised password.
- `409 Conflict` — Username or email already exists.

### 3.4 Update User

**PATCH** `/api/v1/admin/users/:id`

Updates an existing user's username and/or email.

Currently supported fields:

| Field | Type | Description |
|---|---|---|
| `username` | string | New username |
| `email` | string | New email |

Both fields are optional, but at least one must be supplied.

Example — update both:

```http
PATCH /api/v1/admin/users/3
```

```json
{
  "username": "updateduser",
  "email": "updated@example.com"
}
```

Example — update username only:

```json
{
  "username": "newusername"
}
```

Example — update email only:

```json
{
  "email": "newemail@example.com"
}
```

Example response:

```json
{
  "message": "User updated successfully.",
  "user": {
    "id": "3",
    "username": "updateduser",
    "email": "updated@example.com",
    "display_name": null,
    "is_active": true,
    "global_role": "USER",
    "created_at": "2026-12-04T22:43:16.390Z",
    "updated_at": "2026-12-05T20:30:00.000Z"
  }
}
```

Possible errors:

- `400 Bad Request` — Empty request body or invalid username/email.
- `404 Not Found` — User does not exist.
- `409 Conflict` — Username or email already exists.

**Frontend note:** Although the backend repository supports additional update fields, the current controller only exposes `username` and `email` through this endpoint.

### 3.5 Deactivate User

**DELETE** `/api/v1/admin/users/:id`

Deactivates a user account.

Example:

```http
DELETE /api/v1/admin/users/3
```

No request body is required.

Successful response:

```json
{
  "message": "User deactivated successfully."
}
```

Possible errors:

- `401 Unauthorized` — Authentication required.
- `403 Forbidden` — Attempt to deactivate own account.
- `403 Forbidden` — Attempt to deactivate the last active administrator.
- `404 Not Found` — User does not exist.

**Important: Soft Deletion**

This endpoint does not permanently delete the user from PostgreSQL.

It updates:

```sql
is_active = FALSE
```

The user's database record and associated historical data are preserved.

The frontend should therefore treat `is_active: false` as a deactivated account, not as a permanently deleted record.

### 3.6 Enable User

**PATCH** `/api/v1/admin/users/:id/enable`

Enables a user account by setting `is_active` to `true`. No request body is required.
Calling this endpoint for an account that is already active succeeds and returns the
current user record.

Example:

```http
PATCH /api/v1/admin/users/3/enable
```

Successful response:

```json
{
  "message": "User enabled successfully.",
  "user": {
    "id": "3",
    "username": "user2",
    "email": "user2@transcendence.local",
    "display_name": null,
    "is_active": true,
    "global_role": "USER",
    "created_at": "2026-12-04T22:43:16.390Z",
    "updated_at": "2026-12-05T20:45:00.000Z"
  }
}
```

Possible errors:

- `401 Unauthorized` — Authentication required.
- `403 Forbidden` — Administrator privileges required.
- `404 Not Found` — User does not exist.

---

## 4. User Object

The main user object returned by the administrative retrieval endpoints contains:

| Field | Type | Description |
|---|---|---|
| `id` | string | User ID |
| `username` | string | Username |
| `email` | string | Email address |
| `display_name` | string / null | Display name |
| `is_active` | boolean | Account activation status |
| `global_role` | string | `USER` or `ADMIN` |
| `created_at` | string | Creation timestamp |
| `updated_at` | string | Last update timestamp |

Some additional fields may be returned by the create endpoint, such as `badge_color`.

The frontend should not assume every response has exactly the same object shape.

---

## 5. Frontend Integration Recommendations

### Admin Users Page

The frontend can build an administration page with:

- Users table.
- Username and email columns.
- Global role indicator.
- Account status indicator.
- Creation date.
- Pagination controls.
- View user action.
- Create user action.
- Edit user action.
- Deactivate user action.

### Suggested UI Behavior

**Active account**

```text
is_active = true
```

Display: Active.

**Deactivated account**

```text
is_active = false
```

Display: Deactivated.

**Global role**

```text
global_role = ADMIN
```

Display: Administrator.

```text
global_role = USER
```

Display: User.

### Deactivation Confirmation

Before calling DELETE, show a confirmation dialog.

Suggested message:

"Are you sure you want to deactivate this account? The account will become inactive, but its historical data will be preserved."

If the backend returns `403`, display the returned error message.

Do not assume every deactivation request will succeed.

---

## 6. Error Handling

The backend uses centralized error handling.

The frontend should handle these HTTP statuses:

| Status | Meaning |
|---|---|
| `200` | Request successful |
| `400` | Invalid request data |
| `401` | Authentication required |
| `403` | Insufficient privileges or forbidden operation |
| `404` | User not found |
| `409` | Username or email conflict |
| `500` | Internal server error |

Use the returned JSON `message` to display appropriate feedback.

Example:

```json
{
  "message": "Username or email already exists."
}
```

---

## 7. Important Integration Notes

1. All routes are under `/api/v1/admin`.
2. All endpoints require an authenticated ADMIN account.
3. IDs are represented as strings in API responses.
4. Pagination is supported on the users listing endpoint.
5. New users created by an administrator receive the `USER` role.
6. Updating a user currently supports only `username` and `email`.
7. Deactivation is a soft delete.
8. An administrator cannot deactivate their own account.
9. The last active administrator cannot be deactivated.
10. The frontend should handle errors returned by the backend rather than assuming successful operations.

---

## 8. Implementation Status

The following backend functionality has been implemented:

- [x] List users.
- [x] Retrieve user by ID.
- [x] Create user.
- [x] Update username.
- [x] Update email.
- [x] Prevent duplicate usernames and emails.
- [x] Deactivate users using soft deletion.
- [x] Enable previously deactivated users.
- [x] Prevent self-deactivation.
- [x] Implement last-active-admin protection.
- [x] Require authentication.
- [x] Require administrator privileges.
- [x] TypeScript compilation check.

Manual HTTP tests were completed for listing, retrieval, creation, updating, deactivation, nonexistent users, and self-deactivation.

The last-active-admin protection is implemented but has not yet been directly verified through an HTTP request.

**The frontend can now integrate with the six endpoints listed in Section 2.**