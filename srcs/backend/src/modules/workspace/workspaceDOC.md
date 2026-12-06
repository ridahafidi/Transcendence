# Workspace Backend Documentation

This document describes the backend implementation of the workspace feature. It covers the Express routes, validation, service and repository layers, PostgreSQL schema, authentication, and error behavior. It does not document frontend components or frontend API calls.

## 1. Base URL and Module Location

The workspace router is mounted at:

```text
/api/v1/workspaces
```

The implementation is split across:

- `srcs/backend/src/modules/workspace/workspace.routes.ts`
- `srcs/backend/src/modules/workspace/workspace.controller.ts`
- `srcs/backend/src/modules/workspace/workspace.service.ts`
- `srcs/backend/src/modules/workspace/workspace.repository.ts`
- `srcs/shared/src/workspace.schema.ts`
- `srcs/shared/src/pagination.schema.ts`
- `srcs/backend/src/db/migrations/001_initial_schema.sql`

## 2. Authentication

Every workspace route requires authentication.

The `authenticate` middleware reads the `access_token` cookie, verifies the JWT, and adds the authenticated user ID to `req.user.id`.

Example cookie:

```text
access_token=<JWT>
```

Unauthenticated requests, missing cookies, invalid tokens, or tokens without a subject return HTTP `401`.

## 3. Available Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/v1/workspaces` | List workspaces the authenticated user belongs to |
| `POST` | `/api/v1/workspaces` | Create a workspace owned by the authenticated user |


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


## 4. Create a Workspace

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

## 6. Database Design

The initial migration defines the core workspace tables.

### `workspaces`

| Column | Type | Behavior |
|---|---|---|
| `id` | `BIGINT` identity | Primary key |
| `name` | `VARCHAR(150)` | Required |
| `description` | `TEXT` | Optional |
| `created_by` | `BIGINT` | Foreign key to `users.id` |
| `created_at` | `TIMESTAMPTZ` | Defaults to current time |

Deleting a workspace user also does not cascade because `created_by` uses a normal foreign key. Deleting a workspace itself cascades to dependent member rows and related workspace rows such as tasks, where migrations define such cascades.

### `workspace_members`

| Column | Type | Behavior |
|---|---|---|
| `id` | `BIGINT` identity | Primary key |
| `workspace_id` | `BIGINT` | Foreign key to `workspaces.id`; cascades on workspace deletion |
| `user_id` | `BIGINT` | Foreign key to `users.id`; cascades on user deletion |
| `role` | `VARCHAR(50)` | `OWNER`, `MODERATOR`, or `MEMBER`; defaults to `MEMBER` |
| `joined_at` | `TIMESTAMPTZ` | Defaults to current time |

The pair `(workspace_id, user_id)` is unique, so a user can belong to a workspace only once.

The creator is inserted with role `OWNER`. No other membership-management endpoint or role-change endpoint is implemented currently.

### Workspace-related indexes

The initial migration adds:

- `idx_workspace_members_user_id` on `workspace_members(user_id)`
- `idx_tasks_workspace_status` on `tasks(workspace_id, status)`

These support filtering workspaces by membership and counting tasks by workspace/status.