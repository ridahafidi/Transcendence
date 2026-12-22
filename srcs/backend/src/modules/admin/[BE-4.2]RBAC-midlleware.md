# BE-4.2 — Role-Based Access Control (RBAC)

## 1. Overview

The RBAC middleware protects administrative endpoints by verifying that the currently authenticated user has administrator privileges.

The implementation uses the existing authentication system and the `global_role` field in the users table.

Currently supported global roles:

- `ADMIN`
- `USER`

Only users with `global_role = ADMIN` can access protected administrative routes.

## 2. Authorization Flow

The authorization process follows this order:

1. The request reaches the admin router.
2. The `authenticate` middleware verifies the user's session.
3. The authenticated user ID is attached to `req.user.id`.
4. The `requireAdmin` middleware retrieves the current user from the database.
5. The user's `global_role` is checked.
6. If the role is `ADMIN`, the request continues.
7. Otherwise, access is denied.

```text
Incoming Request
       |
       v
  authenticate
       |
       v
  Is user authenticated?
       |
   No  |  Yes
       | 
       v
   401 Unauthorized
          |
          v
      requireAdmin
          |
          v
   Retrieve current user
          |
          v
    Check global_role
          |
     +----+----+
     |         |
   ADMIN      USER
     |         |
     v         v
  next()    403 Forbidden
     |
     v
 Protected Controller
```

## 3. Admin Middleware

File:

`src/modules/admin/middlewares/require-admin.middleware.ts`

The middleware performs three checks.

### Check 1 — Authentication context

The admin router applies the `authenticate` middleware before `requireAdmin`,
so requests reaching this middleware already have an authenticated user ID on
`req.user`.

### Check 2 — User Existence

```ts
const userData = await getCurrentUser(req.user!.id);

if (!userData) {
    res.status(401).json({
        message: 'Authentication required.'
    });
    return;
}
```

The middleware retrieves the current user from the database.

This ensures the authorization decision uses the user's current database information.

### Check 3 — Administrator Role

```ts
if (userData.global_role !== 'ADMIN') {
    res.status(403).json({
        message: 'Admin privileges required.'
    });
    return;
}
```

Only administrators can continue to the protected controller.

### Successful Authorization

```ts
next();
```

If all checks pass, the request proceeds.

## 4. Protecting Admin Routes

File:

`src/modules/admin/routes/admin-user.routes.ts`

The admin router applies both middleware functions globally:

```ts
const adminRouter = Router();

adminRouter.use(authenticate);
adminRouter.use(requireAdmin);
```

This means every route registered after these middleware calls requires authentication and administrator privileges.

Currently protected endpoints:

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/admin/users` | List users |
| GET | `/api/v1/admin/users/:id` | Retrieve user |
| POST | `/api/v1/admin/users` | Create user |
| PATCH | `/api/v1/admin/users/:id` | Update user |
| PATCH | `/api/v1/admin/users/:id/role` | Promote or demote another user |
| DELETE | `/api/v1/admin/users/:id` | Deactivate user |
| PATCH | `/api/v1/admin/users/:id/enable` | Enable user |

The server identifies the acting administrator from the session. The `globalRole` request field applies to the target account. It is optional during creation and required for role changes.

For role changes and deactivation, `updateUserAccess` locks the acting and target accounts in ID order with `SELECT ... FOR UPDATE`. It verifies that the caller is still an active administrator and that the accounts differ. This keeps an active administrator in place even when two admins attempt to remove each other's access concurrently.

## 5. Application Integration

File:

`src/app.ts`

The admin router is mounted using:

```ts
app.use('/api/v1/admin', adminRoutes);
```

This establishes the base path for all administrative endpoints.

The application also mounts centralized error handling:

```ts
app.use(notFound);
app.use(handleError);
```

This ensures errors passed through `next(error)` are handled centrally.

## 6. HTTP Status Codes

The middleware returns the following responses:

### 401 — Unauthorized

Returned when:

- No authenticated user is available.
- The authenticated user cannot be retrieved.

Example:

```json
{
    "message": "Authentication required."
}
```

### 403 — Forbidden

Returned when the authenticated user does not have the ADMIN role.

Example:

```json
{
    "message": "Admin privileges required."
}
```

### Successful Authorization

If the user is an administrator, the middleware calls `next()` and allows the requested operation to continue.

## 7. Security Design Decisions

### Role Retrieved from Database

The middleware uses `getCurrentUser()` to retrieve the current user's role rather than relying on a role value supplied by the frontend.

This prevents clients from granting themselves administrator privileges by modifying request data.

### Middleware Applied at Router Level

Authentication and authorization are applied to the entire admin router instead of repeating the checks inside every controller.

This reduces duplication and ensures all registered admin endpoints are protected.

### Authentication and Authorization Are Separate

The implementation separates two responsibilities:

- `authenticate`: verifies the user's authenticated session.
- `requireAdmin`: verifies the user's administrator privileges.

This makes the middleware reusable and keeps responsibilities clear.

## 8. Frontend Integration

The frontend should use the existing authentication mechanism.

For administrative requests:

- Send requests with the authenticated session cookie.
- Do not send a manually supplied `global_role` as proof of authorization.
- Handle `401` by treating the session as unauthenticated.
- Handle `403` by displaying an access-denied message or redirecting the user.
- Do not assume that hiding admin UI elements provides security.

The backend remains responsible for enforcing administrator access.

## 9. Implementation Status

- [x] Reuse existing authentication middleware.
- [x] Implement `requireAdmin` middleware.
- [x] Retrieve the current user from the database.
- [x] Verify `global_role = ADMIN`.
- [x] Return 401 for unauthenticated requests.
- [x] Return 403 for non-admin users.
- [x] Apply middleware globally to admin routes.
- [x] Mount admin routes in the main Express application.
- [x] Verify admin access.
- [x] Verify normal-user access is rejected.

## 10. Scope and Future Improvements

The current implementation provides global-role authorization with two roles:

- `ADMIN`
- `USER`

It is not yet a fine-grained permission system.

Future improvements could introduce:

- Permission-based authorization.
- Multiple administrator levels.
- Resource-specific access rules.
- Reusable permission middleware.

These are outside the scope of the current BE-4.2 implementation.

---

**BE-4.2 delivers the authorization layer that protects the administrative functionality implemented in BE-4.1.**