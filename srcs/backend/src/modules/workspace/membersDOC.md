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
| `PATCH` | `/api/v1/workspaces/:workspaceId/members/:userId` | Change a workspace member's role |
| `POST` | `/api/v1/workspaces/:workspaceId/members/:userId/transfer-ownership` | Transfer ownership to an existing member |
| `DELETE` | `/api/v1/workspaces/:workspaceId/members/:userId` | Remove a member from a workspace |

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

## Update a member's role

```http
PATCH /api/v1/workspaces/12/members/8
Cookie: access_token=<JWT>
Content-Type: application/json
```

`workspaceId` identifies the workspace and `userId` identifies the existing
member whose role should change. Both IDs must be positive integers. The
requester is identified from authentication, not from the URL or body.

### Request body

```json
{
  "role": "MODERATOR"
}
```

The only accepted field is `role`, which must be `MEMBER` or `MODERATOR`.
Extra fields are rejected. This endpoint changes the role of an existing
member; it does not add a user or transfer workspace ownership.

### Permission rules

Only a workspace `OWNER` can change a member's role. The target must already
belong to the workspace, and the workspace owner cannot be targeted. The
endpoint can promote a member to moderator or demote a moderator to member.
Owners cannot be assigned or transferred through this endpoint.
The requester and target receive `workspace:member_roles_changed` so open
workspace member lists can refresh.

### Successful response

HTTP `200`:

```json
{
  "data": {
    "userId": "8",
    "role": "MODERATOR"
  }
}
```

### Errors

| Status | Meaning |
|---|---|
| `400` | Invalid IDs (`INVALID_MEMBER_PARAMS`) or invalid role/body (`INVALID_MEMBER_ROLE`) |
| `401` | Missing or invalid authentication |
| `403` | Requester is not the workspace owner, target is not a member, or target is the owner |
| `500` | Unexpected server or database error |

## Transfer workspace ownership

```http
POST /api/v1/workspaces/12/members/8/transfer-ownership
Cookie: access_token=<JWT>
```

The authenticated workspace `OWNER` can transfer ownership to another existing
active `MEMBER` or `MODERATOR`. No request body is required. The transfer is atomic:
the selected member becomes `OWNER`, and the previous owner becomes
`MODERATOR`. The operation is serialized per workspace and fails without
changing either role if the requester is no longer the owner or the target is
no longer eligible.

The new owner receives a `WORKSPACE_ROLE_CHANGED` notification. The current
owner cannot transfer ownership to themselves. Both owners receive
`workspace:member_roles_changed` so their open member lists can refresh.

### Successful response

HTTP `200`:

```json
{
  "data": {
    "previousOwnerId": "3",
    "newOwnerId": "8",
    "formerOwnerRole": "MODERATOR"
  }
}
```

### Errors

| Status | Meaning |
|---|---|
| `400` | Invalid member parameters or transfer to self |
| `401` | Missing or invalid authentication |
| `403` | Requester is not the workspace owner |
| `409` | Target is not an active eligible member, or ownership changed before transfer |
| `500` | Unexpected server or database error |

## Remove a member

```http
DELETE /api/v1/workspaces/12/members/8
Cookie: access_token=<JWT>
```

The URL identifies the workspace and the member to remove. The requester is
identified from authentication; do not send a requester ID or request body.

### Permission rules

| Requester's workspace role | Target role | Allowed |
|---|---|---|
| `OWNER` | `MEMBER` or `MODERATOR` | Yes |
| `OWNER` | `OWNER` | No |
| `MODERATOR` | `MEMBER` | Yes |
| `MODERATOR` | `MODERATOR` or `OWNER` | No |
| `MEMBER` or not a workspace member | Any role | No |

Members cannot remove themselves through this endpoint. An owner cannot remove
the owner account; transfer ownership to another member before the former owner
can be removed by the new owner.

When a member is removed, any tasks in this workspace assigned to that member
are set to unassigned. Other task data is retained.

### Successful response

HTTP `204 No Content` with an empty response body.

### Errors

| Status | Meaning |
|---|---|
| `400` | Invalid `workspaceId` or `userId` (`INVALID_MEMBER_PARAMS`) |
| `401` | Missing or invalid authentication |
| `403` | Requester lacks permission, workspace does not exist, or target is not a removable member |
| `500` | Unexpected server or database error |
