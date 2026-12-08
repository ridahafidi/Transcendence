# Workspace Members API

This document describes the member endpoints mounted under:

```text
/api/v1/workspaces/:workspaceId/members
```

All member endpoints require authentication. Send the valid `access_token`
cookie used by the rest of the backend API. The authenticated user's ID is
taken from that token; it is not supplied in the request body.

## Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/v1/workspaces/:workspaceId/members` | List members of a workspace |
| `POST` | `/api/v1/workspaces/:workspaceId/members` | Add a user to a workspace |

`workspaceId` must be a positive integer represented as a string, such as
`12`. An invalid ID returns HTTP `400` with code `INVALID_WORKSPACE_ID`.
Unauthenticated requests return HTTP `401`.

## List workspace members

```http
GET /api/v1/workspaces/12/members
Cookie: access_token=<JWT>
```

Only current workspace members can list members. Both a missing workspace and
a caller who is not a member return HTTP `403` with code
`WORKSPACE_ACCESS_DENIED`. This intentionally does not reveal whether the
workspace ID exists.

### Successful response

HTTP `200`:

```json
{
  "data": [
    {
      "id": "3",
      "username": "alice",
      "displayName": "Alice",
      "badgeColor": "#3B82F6",
      "role": "OWNER",
      "joinedAt": "2026-12-08T03:00:00.000Z"
    }
  ]
}
```

The list is ordered by join time, then member record ID. `displayName` can be
`null`. Roles are `OWNER`, `MODERATOR`, and `MEMBER`.

## Add a member

```http
POST /api/v1/workspaces/12/members
Cookie: access_token=<JWT>
Content-Type: application/json
```

### Request body

```json
{
  "username": "bob",
  "role": "MEMBER"
}
```

Both fields are required. No extra fields are accepted.

| Field | Constraints |
|---|---|
| `username` | Trimmed; 3–20 characters; letters, numbers, and underscores only |
| `role` | `MEMBER` or `MODERATOR` |

The server finds an active account by exact username. Do not send a user ID,
workspace ID, or requester ID in the body; the workspace comes from the URL,
and the requester comes from authentication.

### Who can add whom

| Requester's workspace role | Requested role | Allowed |
|---|---|---|
| `OWNER` | `MEMBER` | Yes |
| `OWNER` | `MODERATOR` | Yes |
| `MODERATOR` | `MEMBER` | Yes |
| `MODERATOR` | `MODERATOR` | No |
| `MEMBER` or not a workspace member | Either role | No |

The authorization check happens before looking up the target account. A
requester who is not a member (or whose workspace does not exist) receives
HTTP `403`. Workspace roles cannot be assigned as `OWNER` through this route.

### Successful response

HTTP `201`:

```json
{
  "data": {
    "userId": "8",
    "role": "MEMBER",
    "joinedAt": "2026-12-08T03:00:00.000Z"
  }
}
```

### Errors

| Status | Meaning |
|---|---|
| `400` | Invalid `workspaceId` or request body (`INVALID_WORKSPACE_ID` or `INVALID_MEMBER_DATA`) |
| `401` | Missing or invalid authentication |
| `403` | Requester is not permitted to add the requested role |
| `404` | No active user was found with the supplied username |
| `409` | The target user is already a member of this workspace |
| `500` | Unexpected server or database error |
