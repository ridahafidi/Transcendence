# Task API — Frontend Integration

## Overview

Tasks belong to a workspace. The API supports listing, creating, editing, assigning, moving between Kanban columns, and deleting tasks. Comments are not supported.

Base URL: `/api/v1/workspaces/:workspaceId/tasks`
## Endpoints

| Method | Path (relative to base URL) | Success | Purpose |
|---|---|---|---|
| GET | `/` | 200 | List workspace tasks |
| POST | `/` | 201 | Create a task |
| PATCH | `/:taskId` | 200 | Update a task, including Kanban status |
| DELETE | `/:taskId` | 204 | Permanently delete a task |

## Permissions

| Action | OWNER | MODERATOR | MEMBER | Non-member |
|---|---|---|---|---|
| View workspace tasks | Yes | Yes | Yes | No |
| Create tasks | Yes | Yes | Yes | No |
| Edit any workspace task | Yes | Yes | Yes | No |
| Change status or priority | Yes | Yes | Yes | No |
| Assign/unassign tasks | Yes | Yes | Yes | No |
| Delete own tasks | Yes | Yes | Yes | No |
| Delete tasks created by others | Yes | Yes | No | No |

An assignee must belong to the same workspace. Being assigned a task does not grant deletion permission. No role grants access to tasks in a workspace where the requester is not a member.

## Common task response

GET returns an array of these objects; POST and PATCH return a single object under `data`.

```ts
 type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE";
 type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

 interface Task {
   id: string;
   workspaceId: string;
   title: string;
   description: string | null;
   status: TaskStatus;
   priority: TaskPriority;
   assignee: {
     id: string;
     username: string;
     displayName: string | null;
     badgeColor: string;
   } | null;
   createdBy: string;
   dueDate: string | null;
   createdAt: string;
   updatedAt: string;
   version: number;
 }
```

Example task:

```json
{
  "id": "15",
  "workspaceId": "42",
  "title": "Implement chat",
  "description": "Use Socket.IO rooms",
  "status": "TODO",
  "priority": "HIGH",
  "assignee": {
    "id": "3",
    "username": "user1",
    "displayName": "User One",
    "badgeColor": "#FF5733"
  },
  "createdBy": "1",
  "dueDate": "2026-12-20T23:59:59.000Z",
  "createdAt": "2026-12-09T08:00:00.000Z",
  "updatedAt": "2026-12-09T08:00:00.000Z",
  "version": 1
}
```

Use `assignee.id` when submitting an assignment. The request field is `assigneeId`, not `assignee`. For display, fall back to `username` if `displayName` is null.

## 1. GET — List tasks

```http
GET /api/v1/workspaces/42/tasks
```

**Frontend sends:** workspace ID in the URL. No body or query parameters are required. Pagination and server-side filtering are not implemented.

**Response:** `200 OK`, `{ "data": [ ...Task objects ] }`. Tasks are sorted by creation time descending, then ID descending.

An empty workspace returns:

```json
{ "data": [] }
```

Group the flat array by `status` to render the three Kanban columns. Unassigned tasks are included (`assignee: null`).

**Edge cases:** invalid workspace ID → 400; unauthenticated → 401; non-member or nonexistent workspace → 403. Empty results are not errors.

## 2. POST — Create task

```http
POST /api/v1/workspaces/42/tasks
Content-Type: application/json
```

```json
{
  "title": "Implement chat",
  "description": "Use Socket.IO rooms",
  "status": "TODO",
  "priority": "HIGH",
  "assigneeId": "3",
  "dueDate": "2026-12-20T23:59:59.000Z"
}
```

| Field | Type | Required | Default / validation |
|---|---|---|---|
| title | string | Yes | Trimmed, 1–200 characters |
| description | string or null | No | null; trimmed, max 5000 characters |
| status | TaskStatus | No | TODO |
| priority | TaskPriority | No | MEDIUM |
| assigneeId | string or null | No | null; existing workspace member |
| dueDate | ISO timestamp or null | No | null; timezone required |

Minimal valid body: `{ "title": "Implement chat" }`.

Do not send `id`, `workspaceId`, `createdBy`, `createdAt`, `updatedAt`, `version`, or other unknown fields. The backend derives the creator from authentication and workspace from the URL.

**Response:** `201 Created`, `{ "data": Task }` (see common task response). The initial version is `1`. Add the returned task to the appropriate Kanban column without needing another GET.

**Edge cases:** missing/blank title, excessive field length, invalid enum/date, unknown fields, nonexistent assignee or assignee outside workspace → 400; unauthenticated → 401; non-member/nonexistent workspace → 403; membership changed between validation and insertion (conditional insert returns no row) → 409.

## 3. PATCH — Update task

```http
PATCH /api/v1/workspaces/42/tasks/15
Content-Type: application/json
```

```json
{
  "title": "Implement real-time chat",
  "priority": "URGENT",
  "version": 1
}
```

All six editable fields from POST are optional and follow the same validation rules, but **no defaults are applied**. `version` is required: a positive integer representing the last version received from the API. At least one editable field must be included. Unknown fields are rejected.

| Input | Effect |
|---|---|
| Field omitted | Preserve existing value |
| Valid non-null value | Replace existing value |
| `description: null` | Clear description |
| `assigneeId: null` | Unassign task |
| `dueDate: null` | Remove deadline |
| `title`, `status` or `priority` set to null | Invalid request |

Move a Kanban card:

```json
{ "status": "IN_PROGRESS", "version": 1 }
```

Unassign a task (assuming its current version is now 2):

```json
{ "assigneeId": null, "version": 2 }
```

**Response:** `200 OK`, `{ "data": Task }` with the complete updated task, refreshed `updatedAt`, and incremented `version`. Replace the local task with the returned object.

### Optimistic locking

Two clients may read version 1. If client A updates successfully, the database version becomes 2. Client B's update using version 1 is rejected with `409 Conflict` rather than overwriting A's changes.

On 409, fetch the workspace tasks again, restore/reconcile the local board, and inform the user. Do not blindly retry with the new version, as this may overwrite another user's changes. On successful updates always store the returned version. If using optimistic UI updates, roll back or refetch when a request fails.

**Edge cases:** missing/invalid version, version-only body, invalid field values, invalid assignee, unknown fields or invalid URL IDs → 400; unauthenticated → 401; non-member → 403; task missing or belonging to a different workspace (requester is a member of the requested workspace) → 404; stale version or conditional update failing after initial checks → 409.

## 4. DELETE — Delete task

```http
DELETE /api/v1/workspaces/42/tasks/15
```

**Frontend sends:** workspace ID and task ID in URL. No request body or version is required.

OWNER and MODERATOR can delete any task in their workspace. MEMBER can delete only tasks they created (`task.createdBy === currentUser.id`). Show a confirmation before deletion.

**Response:** `204 No Content`. There is no JSON body; do not call `response.json()` on success.

Deletion is permanent. It does not delete the workspace, creator, assignee or memberships. Workspace task counts and progress should be refreshed or recalculated.

**Edge cases:** invalid IDs → 400; unauthenticated → 401; non-member or member deleting another user's task → 403; missing task or task in another workspace → 404. Repeating a successful deletion normally returns 404. Concurrent deletion or permission changes after the initial checks may return 403 instead.

DELETE does not check the version, so a recently modified task can still be deleted by an authorized requester.

## Error handling summary

| Status | Frontend action |
|---|---|
| 400 Bad Request | Show validation feedback; correct input |
| 401 Unauthorized | Use existing authentication/session recovery flow |
| 403 Forbidden | Show permission error; refresh membership if necessary |
| 404 Not Found | Refresh task list; resource may have been deleted |
| 409 Conflict | Refresh task list and reconcile changes |
| 500 Internal Server Error | Show generic failure; allow a safe retry or refresh |