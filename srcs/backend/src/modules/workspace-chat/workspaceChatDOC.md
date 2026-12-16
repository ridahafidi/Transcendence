# Workspace Chat — Frontend Integration

## Overview

Each workspace has one shared chat. REST handles message history and creation; Socket.IO delivers new messages in real time. PostgreSQL is the source of truth.

Base URL: `/api/v1/workspaces/:workspaceId/messages`

| Method | Success | Purpose |
|---|---|---|
| GET | 200 | Retrieve paginated message history |
| POST | 201 | Create and broadcast a message |

Message editing, deletion, attachments, read receipts, online presence and typing indicators are not supported in workspace chat.

## Authentication and permissions

Both REST and Socket.IO use the existing HttpOnly `access_token` cookie. The authenticated user ID is determined by the backend, never by the request payload.

| Action | OWNER | MODERATOR | MEMBER | Non-member |
|---|---|---|---|---|
| Read message history | Yes | Yes | Yes | No |
| Send messages | Yes | Yes | Yes | No |
| Subscribe to live messages | Yes | Yes | Yes | No |

New members can access existing message history. Removing a member revokes access but does not delete their previous messages. Deleting a workspace deletes its chat history.

## Common message object

All IDs are positive BIGINT values represented as strings. Timestamps are ISO 8601 strings.

```json
{
  "id": "105",
  "workspaceId": "42",
  "content": "Hello everyone!",
  "sender": {
    "id": "9",
    "username": "ali",
    "displayName": "Ali",
    "badgeColor": "#3B82F6"
  },
  "createdAt": "2026-12-12T15:30:00.000Z"
}
```

`sender.displayName` can be `null`. The same message object is used in REST responses and the `message:new` event.

## 1. GET — Message history

`GET /api/v1/workspaces/42/messages?limit=30`

| Query parameter | Required | Description |
|---|---|---|
| `limit` | No | Integer from 1 to 100; defaults to 30 |
| `before` | No | Message ID cursor for retrieving older messages |

Response — `200 OK`:

```json
{
  "data": {
    "messages": [
      {
        "id": "105",
        "workspaceId": "42",
        "content": "Hello everyone!",
        "sender": {
          "id": "9",
          "username": "ali",
          "displayName": "Ali",
          "badgeColor": "#3B82F6"
        },
        "createdAt": "2026-12-12T15:30:00.000Z"
      }
    ],
    "pagination": {
      "hasMore": true,
      "nextCursor": "105"
    }
  }
}
```

The latest page is returned when `before` is omitted. Messages within each page are ordered by ID ascending (oldest to newest by ID). Use `nextCursor` as `before` to retrieve the next older page.

Example: `GET /api/v1/workspaces/42/messages?limit=30&before=105`

An empty history returns `messages: []`, `hasMore: false` and `nextCursor: null`. When no older page exists, `nextCursor` is `null`.

## 2. POST — Create a message

`POST /api/v1/workspaces/42/messages`

Request body:

```json
{
  "content": "Hello everyone!"
}
```

Content must be a non-empty string after trimming. Extra fields are rejected. There is no separate message character limit, but the HTTP request body limit still applies.

Response — `201 Created`: `{ "data": <message object> }`.

The backend persists the message before broadcasting `message:new` to subscribed sockets, including the sender's subscribed connections. Failed insertions do not produce a message event.

## REST errors

| Status | Code | Meaning |
|---|---|---|
| 400 | `INVALID_WORKSPACE_ID` | Invalid workspace ID |
| 400 | `INVALID_PAGINATION` | Invalid GET query parameters |
| 400 | `INVALID_MESSAGE_CONTENT` | Invalid POST body |
| 401 | — | Missing, invalid or expired authentication |
| 403 | `WORKSPACE_ACCESS_DENIED` | Workspace does not exist or user has no access |
| 500 | — | Unexpected server error |

## 3. Socket.IO connection

Socket.IO uses the same public server origin as REST, with the default `/socket.io/` path. The browser supplies the access cookie automatically when eligible. No token or user ID needs to be included in event payloads.

```ts
import { io } from "socket.io-client";

const socket = io({
  transports: ["websocket"],
  autoConnect: false,
});
```

WebSocket-only transport is used because the backend requires an exact Origin match; same-origin polling requests may omit that header. Connect after authentication. Invalid authentication produces `connect_error` with message `UNAUTHORIZED`; origin or transport rejection may produce a different connection error.

## 4. Socket.IO events

### Client → Server

| Event | Payload | Purpose |
|---|---|---|
| `workspace:join` | `{ workspaceId: "42" }` | Subscribe after membership verification |
| `workspace:leave` | `{ workspaceId: "42" }` | Unsubscribe from live messages |

Both events require an acknowledgement callback.

```ts
socket.emit("workspace:join", { workspaceId: "42" }, (response) => {
  console.log(response);
});
```

Successful acknowledgement:

```json
{ "success": true }
```

Failed acknowledgement:

```json
{
  "success": false,
  "error": {
    "code": "WORKSPACE_ACCESS_DENIED",
    "message": "Workspace access denied"
  }
}
```

Possible acknowledgement error codes: `INVALID_WORKSPACE_ID`, `WORKSPACE_ACCESS_DENIED` (join only), `INTERNAL_ERROR`.

Joining the same room twice does not create duplicate subscriptions. Leaving a room does not require workspace membership and does not revoke REST access.

### Server → Client

| Event | Payload | Meaning |
|---|---|---|
| `message:new` | Message object | A new message has been persisted |
| `workspace:access_revoked` | `{ workspaceId: "42" }` | Membership removed or subscribed workspace deleted |

Membership removal evicts the affected user's active sockets from the workspace room. Workspace deletion evicts its subscribers. Messages are created through REST, not through a Socket.IO send event.

## 5. Lifecycle and edge cases

- **Duplicate delivery:** the POST response and `message:new` can contain the same message. Its ID uniquely identifies it.
- **Reconnection:** room subscriptions are lost on disconnect. Rejoin and reconcile with REST history after reconnecting. Subscribing before fetching history helps avoid a gap; merge overlapping results by ID.
- **Delivery:** live events are not durable. A missed broadcast does not mean the message was lost from PostgreSQL.
- **Authentication expiry:** the socket is disconnected when its access JWT expires (15 minutes from issuance). Refresh via `POST /api/v1/auth/refresh` and explicitly reconnect after server-initiated disconnection. Refreshing cookies alone does not renew an existing socket's authentication.
- **Logout:** disconnect the client socket. Immediate server-side session revocation is not provided by the current stateless access JWT design.
- **Content:** messages are plain text, not trusted HTML.

## Implementation status

Basic terminal-to-terminal broadcasting has been tested successfully. Comprehensive frontend integration, workspace isolation, membership eviction, deletion and reconnection tests remain pending. Concurrent membership removal and room subscription have a known small race window; overlapping join/leave operations also require further verification.
