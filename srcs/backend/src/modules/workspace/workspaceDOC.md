# Workspace Backend Documentation

This document describes the backend implementation of the workspace feature. It covers the Express routes, validation, service and repository layers, PostgreSQL schema, authentication, and error behavior. It does not document frontend components or frontend API calls.

## 1. Base URL and Module Location

The workspace router is mounted at:

```text
/api/v1/workspaces
```

The implementation is split across:

- `srcs/backend/src/modules/workspace/routes/workspace.routes.ts`
- `srcs/backend/src/modules/workspace/controllers/workspace.controller.ts`
- `srcs/backend/src/modules/workspace/services/workspace.service.ts`
- `srcs/backend/src/modules/workspace/repositories/workspace.repository.ts`
- `srcs/shared/src/workspace.schema.ts`
- `srcs/shared/src/pagination.schema.ts`
- `srcs/backend/src/db/migrations/001_initial_schema.sql`

## 2. Authentication

Every workspace route requires authentication.

The `authenticate` middleware reads the `access_token` cookie, verifies the JWT, and adds the authenticated user ID to `req.user.id`.

Unauthenticated requests, missing cookies, invalid tokens, or tokens without a subject return HTTP `401`.

## 3. Available Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/v1/workspaces` | List workspaces the authenticated user belongs to |
| `GET` | `/api/v1/workspaces/:workspaceId` | Get a workspace the authenticated user belongs to |
| `GET` | `/api/v1/workspaces/:workspaceId/members` | List members (workspace members only) |
| `POST` | `/api/v1/workspaces` | Create a workspace owned by the authenticated user |
| `PATCH` | `/api/v1/workspaces/:workspaceId` | Update a workspace name and/or description (owner or moderator) |
| `DELETE` | `/api/v1/workspaces/:workspaceId` | Delete a workspace (owner only) |

## 4. List Workspaces

### Request

```http
GET /api/v1/workspaces?page=1&limit=8
Cookie: access_token=<JWT>
```

### Query parameters

| Parameter | Type | Required | Default | Constraints |
|---|---|---|---|---|
| `page` | Integer | No | `1` | Greater than or equal to 1 |
| `limit` | Integer | No | `8` | Integer from 1 to 50 |

The values are coerced and validated with Zod in `srcs/shared/src/pagination.schema.ts`.

Invalid pagination produces:

```http
HTTP 400
```

```json
{
  "error": {
    "code": "INVALID_PAGINATION",
    "message": "Invalid pagination parameters"
  }
}
```

### Processing flow

1. `authenticate` verifies the JWT cookie and sets `req.user.id`.
2. The controller validates `page` and `limit`.
3. The service passes the authenticated user ID and pagination values to the repository.
4. The repository calculates:

```text
offset = (page - 1) * limit
```

5. PostgreSQL selects only workspaces with a matching `workspace_members.user_id`.
6. A second query calculates the total number of matching workspaces.


### Successful response

```http
HTTP 200
```

```json
{
  "data": {
    "workspaces": [
      {
        "id": "12",
        "name": "Engineering",
        "description": "Engineering team",
        "taskCount": 10,
        "progressPercentage": 60,
        "members": [
          {
            "id": "3",
            "name": "Alice",
            "badgeColor": "#3B82F6"
          }
        ]
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 8,
      "total": 1,
      "totalPages": 1
    }
  }
}
```


## 5. Create a Workspace

### Request

```http
POST /api/v1/workspaces
Cookie: access_token=<JWT>
Content-Type: application/json
```

```json
{
  "name": "Engineering",
  "description": "Engineering team workspace"
}
```

`description` is optional.

### Input validation

The shared Zod `workspaceSchema` requires:

| Field | Type | Required | Constraints |
|---|---|---|---|
| `name` | String | Yes | Trimmed, 2 to 255 characters |
| `description` | String | No | Trimmed, maximum 2000 characters |

Unknown fields are accepted or removed by Zod object parsing behavior rather than explicitly rejected by the controller.

Invalid input produces HTTP `400` with:

```json
{
  "error": {
    "code": "INVALID_WORKSPACE_INFO",
    "message": "Invalid workspace information"
  }
}
```


### Processing flow

Creation uses a PostgreSQL transaction:

1. Start `BEGIN`.
2. Insert a row into `workspaces` with:
   - `name`
   - `description`
   - `created_by` set to the authenticated user
3. Insert a row into `workspace_members` for the creator with role `OWNER`.
4. Load the creator's public member fields.
5. Commit the transaction.

The description is trimmed. If it is absent or empty after trimming, it is stored as `NULL`.

If any database step fails, the repository rolls back and throws a generic `Failed to create workspace` error.

### Successful response

```http
HTTP 201
```

```json
{
  "data": {
    "id": "12",
    "name": "Engineering",
    "description": "Engineering team workspace",
    "taskCount": 0,
    "progressPercentage": 0,
    "members": [
      {
        "id": "3",
        "name": "Alice",
        "badgeColor": "#3B82F6"
      }
    ]
  }
}
```

## 6. Update or Delete a Workspace

Both endpoints require a positive integer `workspaceId`. Invalid IDs return HTTP `400`.

### Update

```http
PATCH /api/v1/workspaces/12
Content-Type: application/json
```

Send at least one of `name` or `description`; unknown fields are rejected. Only workspace owners and moderators may update. Success returns HTTP `200` with the updated `id`, `name`, and `description`.

### Delete

```http
DELETE /api/v1/workspaces/12
```

Only the workspace owner may delete it. Success returns HTTP `204` with no body; deletion cascades to related workspace data. Requests without the required role return HTTP `403`.

## 7. Get a Workspace

```http
GET /api/v1/workspaces/12
Cookie: access_token=<JWT>
```

Only workspace members can retrieve the workspace. A workspace the user does
not belong to is returned as HTTP `404`. The response uses the same workspace
shape as the list endpoint.

## 8. Get Workspace Members

```http
GET /api/v1/workspaces/12/members
Cookie: access_token=<JWT>
```

The endpoint returns the workspace's member list to authenticated workspace
members. Both a workspace that does not exist and a caller who is not a member
return HTTP `403` with code `WORKSPACE_ACCESS_DENIED`. This intentionally avoids
revealing whether a workspace ID exists.

An invalid workspace ID returns HTTP `400`. Unauthenticated requests return
HTTP `401`.