# Workspace Backend Documentation

This document describes the workspace-level API. Workspace member and task
endpoints are documented separately in `membersDOC.md` and
`../task/taskDOC.md`.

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

## 2. Authentication

Every workspace route requires authentication.

The `authenticate` middleware reads the `access_token` cookie, verifies the JWT, and adds the authenticated user ID to `req.user.id`.

Unauthenticated requests, missing cookies, invalid tokens, or tokens without a subject return HTTP `401`.

## 3. Available Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/v1/workspaces` | List workspaces the authenticated user belongs to |
| `GET` | `/api/v1/workspaces/:workspaceId` | Get a workspace the authenticated user belongs to |
| `POST` | `/api/v1/workspaces` | Create a workspace owned by the authenticated user |
| `PATCH` | `/api/v1/workspaces/:workspaceId` | Update a workspace name and/or description (owner or moderator) |
| `DELETE` | `/api/v1/workspaces/:workspaceId` | Delete a workspace (owner only) |

## 4. List Workspaces

### Request

```http
GET /api/v1/workspaces?page=1&limit=8&filter=with_tasks&sort=recent
Cookie: access_token=<JWT>
```

### Query parameters

| Parameter | Type | Required | Default | Constraints |
|---|---|---|---|---|
| `page` | Integer | No | `1` | Greater than or equal to 1 |
| `limit` | Integer | No | `8` | Integer from 1 to 50 |
| `filter` | String | No | `all` | `all`, `with_tasks`, or `without_tasks` |
| `sort` | String | No | `recent` | `recent`, `name`, or `tasks` |

`with_tasks` includes workspaces with at least one task; `without_tasks` includes
workspaces with no tasks. `recent` sorts by creation time descending, `name`
sorts alphabetically (case-insensitive), and `tasks` sorts by task count
descending. Ties are ordered by workspace ID descending. All values are coerced
and validated with Zod in `srcs/shared/src/workspace.schema.ts`.

Invalid query parameters produce:

```http
HTTP 400
```

```json
{
  "error": {
    "code": "INVALID_WORKSPACE_QUERY",
    "message": "Invalid workspace query parameters"
  }
}
```

### Processing flow

1. `authenticate` verifies the JWT cookie and sets `req.user.id`.
2. The controller validates `page`, `limit`, `filter`, and `sort`.
3. The service passes the authenticated user ID and validated query to the repository.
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
| `name` | String | Yes | Trimmed, 2 to 150 characters |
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
4. Create a `WORKSPACE_CHANNEL` conversation linked to the workspace.
5. Load the creator's public member fields.
6. Commit the transaction.

The description is trimmed. If it is absent or empty after trimming, it is stored as `NULL`.

Workspace, owner membership, and conversation are created atomically. Workspace
members are authorized to access the channel through their workspace membership.
If any database step fails, the repository rolls back and throws a generic
`Failed to create workspace` error.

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
