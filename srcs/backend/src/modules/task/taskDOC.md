# Tasks API

This document describes the workspace task endpoints currently implemented.
The task router is mounted under:

```text
/api/v1/workspaces/:workspaceId/tasks
```

## Authentication

All task endpoints require authentication. Send the valid `access_token`
cookie. The authenticated user ID comes from the token; do not send a
requester ID in the URL or body.

Only current workspace members can list, create, or update tasks. All current
workspace roles (`OWNER`, `MODERATOR`, and `MEMBER`) have the same task
permissions.

## Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/v1/workspaces/:workspaceId/tasks` | List tasks in a workspace |
| `POST` | `/api/v1/workspaces/:workspaceId/tasks` | Create a task |
| `PATCH` | `/api/v1/workspaces/:workspaceId/tasks/:taskId` | Update a task using optimistic locking |

`workspaceId` and `taskId` must be positive decimal integer strings, such as
`12` and `41`. Zero and IDs with leading zeros are rejected.

## Task response

List, create, and update responses contain the same task shape:

```json
{
  "id": "41",
  "workspaceId": "12",
  "title": "Prepare release notes",
  "description": "Summarize the changes for this release.",
  "status": "TODO",
  "priority": "MEDIUM",
  "assignee": {
    "id": "3",
    "username": "alice",
    "displayName": "Alice",
    "badgeColor": "#3B82F6"
  },
  "createdBy": "8",
  "dueDate": "2026-12-20T17:00:00.000Z",
  "createdAt": "2026-12-09T08:00:00.000Z",
  "updatedAt": "2026-12-09T08:00:00.000Z",
  "version": 1
}
```

`assignee` is `null` when the task is unassigned. `description` and `dueDate`
can also be `null`. IDs are returned as strings. `status` is one of `TODO`,
`IN_PROGRESS`, or `DONE`; `priority` is one of `LOW`, `MEDIUM`, `HIGH`, or
`URGENT`.

## List tasks

```http
GET /api/v1/workspaces/12/tasks
Cookie: access_token=<JWT>
```

Returns all tasks belonging to the workspace. There is currently no
pagination. Tasks are ordered by creation time, newest first, with ID as a
tie-breaker.

### Successful response

HTTP `200`:

```json
{
  "data": [
    {
      "id": "41",
      "workspaceId": "12",
      "title": "Prepare release notes",
      "description": "Summarize the changes for this release.",
      "status": "TODO",
      "priority": "MEDIUM",
      "assignee": null,
      "createdBy": "8",
      "dueDate": null,
      "createdAt": "2026-12-09T08:00:00.000Z",
      "updatedAt": "2026-12-09T08:00:00.000Z",
      "version": 1
    }
  ]
}
```

An empty workspace returns `"data": []`.

## Create a task

```http
POST /api/v1/workspaces/12/tasks
Cookie: access_token=<JWT>
Content-Type: application/json
```

### Request body

```json
{
  "title": "Prepare release notes",
  "description": "Summarize the changes for this release.",
  "status": "TODO",
  "priority": "MEDIUM",
  "assigneeId": "3",
  "dueDate": "2026-12-20T17:00:00.000Z"
}
```

Only `title` is required. Omitted values default to `description: null`,
`status: "TODO"`, `priority: "MEDIUM"`, `assigneeId: null`, and `dueDate:
null`. Extra fields are rejected.

| Field | Constraints |
|---|---|
| `title` | Required string; trimmed; 1–200 characters |
| `description` | Optional nullable string; trimmed; maximum 5000 characters |
| `status` | Optional; `TODO`, `IN_PROGRESS`, or `DONE` |
| `priority` | Optional; `LOW`, `MEDIUM`, `HIGH`, or `URGENT` |
| `assigneeId` | Optional nullable positive decimal ID string; assignee must be a member of this workspace |
| `dueDate` | Optional nullable ISO 8601 datetime with a timezone offset, such as a `Z` suffix |

The workspace ID comes from the URL, and `createdBy` comes from
authentication. Do not send either in the body.

### Successful response

HTTP `201`:

```json
{
  "data": {
    "id": "41",
    "workspaceId": "12",
    "title": "Prepare release notes",
    "description": "Summarize the changes for this release.",
    "status": "TODO",
    "priority": "MEDIUM",
    "assignee": {
      "id": "3",
      "username": "alice",
      "displayName": "Alice",
      "badgeColor": "#3B82F6"
    },
    "createdBy": "8",
    "dueDate": "2026-12-20T17:00:00.000Z",
    "createdAt": "2026-12-09T08:00:00.000Z",
    "updatedAt": "2026-12-09T08:00:00.000Z",
    "version": 1
  }
}
```

Use the returned task ID and version for subsequent requests.

## Update a task

```http
PATCH /api/v1/workspaces/12/tasks/41
Cookie: access_token=<JWT>
Content-Type: application/json
```

Every PATCH requires the task's current `version` and at least one task field
to update. Send only the fields that changed, plus `version`.

```json
{
  "version": 1,
  "status": "IN_PROGRESS",
  "description": "Add the final release highlights."
}
```

The editable fields and constraints are the same as for task creation.
`description`, `assigneeId`, and `dueDate` accept `null` to clear their values.
`title`, `status`, and `priority` cannot be `null`. Unknown fields are
rejected, and a body containing only `version` is rejected.

### Optimistic locking

Use the `version` returned by the latest GET, POST, or PATCH response. A
successful update increments the version by one and returns the complete
updated task. If another update has changed the task since the supplied
version, the PATCH returns HTTP `409`; refresh the task and retry with its
latest version. The version is also incremented when an update changes task
fields, and the task's `updatedAt` is refreshed.

### Successful response

HTTP `200`:

```json
{
  "data": {
    "id": "41",
    "workspaceId": "12",
    "title": "Prepare release notes",
    "description": "Add the final release highlights.",
    "status": "IN_PROGRESS",
    "priority": "MEDIUM",
    "assignee": null,
    "createdBy": "8",
    "dueDate": null,
    "createdAt": "2026-12-09T08:00:00.000Z",
    "updatedAt": "2026-12-09T09:00:00.000Z",
    "version": 2
  }
}
```

## Errors

Application errors use this response shape:

```json
{
  "error": {
    "code": "INVALID_TASK_DATA",
    "message": "Invalid task data"
  }
}
```