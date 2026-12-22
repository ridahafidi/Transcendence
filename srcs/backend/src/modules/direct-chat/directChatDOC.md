# Direct Chat & Online Presence — Frontend Integration

## 1. Overview

NEXA supports private, one-to-one conversations between accepted friends. Direct chat is independent of workspace chat. REST handles conversation lists, message history and message creation; PostgreSQL is the source of truth. Socket.IO provides reusable online presence for both the Friends and Messages pages.


## 2. API summary

Base URL: `/api/v1/conversations`

| Method | Path relative to base | Success | Purpose |
|---|---|---|---|
| GET | `/` | 200 | List existing direct conversations |
| GET | `/direct/:friendId/messages` | 200 | Retrieve message history with a friend |
| POST | `/direct/:friendId/messages` | 201 | Send a message; create conversation if necessary |

| Socket.IO event | Direction | Purpose |
|---|---|---|
| `presence:get` | Client → server (acknowledgement) | Retrieve online accepted friends |
| `presence:update` | Server → client | Receive a friend's current online/offline status |

## 3. Authentication and business rules

REST and Socket.IO use the existing HttpOnly `access_token` cookie. The backend determines the authenticated user from the token. Never supply a sender ID or a user ID to impersonate another account.

All database IDs are positive BIGINT values represented as strings. `friendId` is the other user's ID, not the friendship ID or conversation ID.

| Action | Accepted friend | Pending request / non-friend |
|---|---|---|
| Open direct message history | Yes | No |
| Send a direct message | Yes | No |
| See presence | Yes | No |

Workspace roles do not grant direct-chat access. Self-messaging is prohibited. A conversation is created only when the first message is successfully sent, not when a user opens the chat from Friends. Both participants share the same conversation. Removing a friendship deletes its conversation and messages through cascading foreign keys. Re-friending starts a new conversation with no old history.

## 4. GET — Conversation list

`GET /api/v1/conversations`

No request body or pagination parameters are required by the current contract. This endpoint supplies the Messages page sidebar. Only existing direct conversations are returned, ordered by latest message first. Friends who have never exchanged a message do not appear here.

Response — `200 OK`:

```json
{
  "data": [
    {
      "id": "42",
      "friend": {
        "id": "12",
        "username": "sara",
        "displayName": "Sara Benali",
        "badgeColor": "#EAB308",
        "avatarFileId": null
      },
      "lastMessage": {
        "id": "108",
        "content": "Perfect, see you at the meeting.",
        "senderId": "12",
        "createdAt": "2026-12-15T14:00:00.000Z"
      }
    }
  ]
}
```

`id` identifies the conversation. `friend.id` identifies the user to use in message endpoints. `displayName` and `avatarFileId` can be null. Use `username` as a fallback display name. `lastMessage` is non-null because conversations are created with their first message. An empty list is returned as `{ "data": [] }`.


## 5. Common direct message object

```json
{
  "id": "108",
  "conversationId": "42",
  "content": "Hello Sara!",
  "sender": {
    "id": "9",
    "username": "ali",
    "displayName": "Ali",
    "badgeColor": "#3B82F6"
  },
  "createdAt": "2026-12-15T14:00:00.000Z"
}
```

`sender.displayName` may be null. Compare `sender.id` with the authenticated user's ID to determine whether a message belongs on the outgoing or incoming side of the chat.

## 6. GET — Message history

`GET /api/v1/conversations/direct/12/messages?limit=30`

| Parameter | Location | Required | Meaning |
|---|---|---|---|
| `friendId` | Path | Yes | Other user's ID |
| `limit` | Query | No | Integer 1–100; default 30 |
| `before` | Query | No | Message ID cursor for older messages |

Response — `200 OK`:

```json
{
  "data": {
    "conversationId": "42",
    "messages": [
      {
        "id": "108",
        "conversationId": "42",
        "content": "Hello Sara!",
        "sender": {
          "id": "9",
          "username": "ali",
          "displayName": "Ali",
          "badgeColor": "#3B82F6"
        },
        "createdAt": "2026-12-15T14:00:00.000Z"
      }
    ],
    "pagination": {
      "hasMore": true,
      "nextCursor": "108"
    }
  }
}
```

Messages within each page are returned oldest-first. The backend fetches one extra row to determine whether older messages exist. When `hasMore` is true, request the next page using the supplied `nextCursor` (the oldest message ID in the current page):

```http
GET /api/v1/conversations/direct/12/messages?limit=30&before=108
```

Prepend older pages to the existing history, preserve scroll position and deduplicate by message ID. Stop when `hasMore` is false. Do not calculate cursors yourself or use timestamps as cursors.

### Opening a chat for the first time

An accepted friend without an existing conversation receives `200 OK`, not `404`:

```json
{
  "data": {
    "conversationId": null,
    "messages": [],
    "pagination": {
      "hasMore": false,
      "nextCursor": null
    }
  }
}
```

Show an empty chat with the friend's profile and message input. No database conversation is created by this GET request. A pending or removed friendship is different: access is denied.

## 7. POST — Send a message

`POST /api/v1/conversations/direct/12/messages`

Header: `Content-Type: application/json`

```json
{
  "content": "Hello Sara!"
}
```

Content must be a string, trimmed, non-empty, at most 4,000 characters and contain no null byte. Additional body properties are rejected by the strict shared schema.

Response — `201 Created`:

```json
{
  "data": {
    "id": "108",
    "conversationId": "42",
    "content": "Hello Sara!",
    "sender": {
      "id": "9",
      "username": "ali",
      "displayName": "Ali",
      "badgeColor": "#3B82F6"
    },
    "createdAt": "2026-12-15T14:00:00.000Z"
  }
}
```

The backend locks the accepted friendship in a PostgreSQL transaction, creates or reuses its unique conversation, inserts the message and commits. Concurrent first messages cannot create duplicate conversations. If insertion fails, creation of a new conversation is rolled back. An offline recipient can still receive persisted messages when they next load history.

Frontend behavior: disable duplicate submissions while sending, append the returned message on success, clear the input, update the conversation ID and sidebar preview (or refetch the list). Preserve the draft on failure. Automatic retries after an ambiguous network failure can create duplicate messages because idempotency keys are not implemented.

## 8. REST errors and edge cases

| HTTP status | Situation | Handling |
|---|---|---|
| 400 | Invalid friend ID (`INVALID_FRIEND_ID`) | Do not retry unchanged |
| 400 | Invalid pagination (`INVALID_PAGINATION`) | Correct query parameters |
| 400 | Invalid content (`INVALID_MESSAGE_CONTENT`) | Keep draft and show validation feedback |
| 400 | Self-messaging (`INVALID_CHAT_PARTICIPANT`) | Prevent opening/sending to self |
| 401 | Missing or invalid authentication | Use existing authentication recovery |
| 403 | No accepted friendship (`DIRECT_CHAT_ACCESS_DENIED`) | Close inaccessible chat and refresh friends/conversations |
| 500 | Unexpected backend failure | Show retryable error; avoid blind POST retries |


## 9. Real-time connection

Reuse the existing application-level Socket.IO connection. Do not create a separate socket for each page or conversation. Connect after authentication, with credentials enabled and the configured allowed origin. The existing middleware verifies the access token and active account, stores the authenticated user ID and token expiry, and joins the personal room `user:<userId>`.


## 10. Online presence — shared feature

A user is online when at least one authenticated Socket.IO connection belongs to their personal room. The default in-memory adapter supplies the room membership count. Presence is not tied to an open conversation, a particular route, HTTP activity or merely possessing a valid JWT.

Only accepted friends are included in snapshots and targeted for presence broadcasts. No database presence column is updated.

| Connection transition | Event |
|---|---|
| First connection (0 → 1) | Online |
| Additional tab/device (1 → 2 or more) | None |
| One tab closes but another remains | None |
| Last connection closes (1 → 0) | Offline |

The server rechecks the user's current room state after its asynchronous friendship lookup to avoid broadcasting an obsolete status. Rapid reconnects may still produce duplicate absolute-state updates, which are safe to apply repeatedly.

## 11. Client event — `presence:get`

Direction: client → server. No application payload. Pass the acknowledgement callback as the first argument after the event name.

```ts
socket.emit("presence:get", (response) => {
  console.log(response);
});
```

Success acknowledgement:

```json
{
  "success": true,
  "data": {
    "onlineFriendIds": ["12", "15"]
  }
}
```

An empty array means no accepted friends are currently online. The response is a complete snapshot, not a delta. Replace the existing online-ID set with it. It does not return profiles or all offline users.

Failure acknowledgement:

```json
{
  "success": false,
  "error": {
    "code": "INTERNAL_ERROR",
    "message": "Failed to retrieve online friends"
  }
}
```

A missing callback is ignored. An expired or disconnected socket may receive no acknowledgement.
## 12. Server event — `presence:update`

Direction: server → client. No client acknowledgement is required.

Online:

```json
{ "userId": "12", "isOnline": true }
```

Offline:

```json
{ "userId": "12", "isOnline": false }
```

The backend sends this event to personal rooms of accepted friends, including all their connected devices. Add the ID to the online set when true; remove it when false. Never toggle the previous state. This event does not contain message data or indicate whether the friend is currently reading the chat.

## 13. Frontend integration — one shared presence store

Maintain a reactive `Set<string>` of online friend IDs and a synchronization status at application level. Both Friends and Messages should read the same store.

### Friendship changes

After accepting a request (including reverse-request auto-acceptance), refresh the friends list and request a fresh presence snapshot. After removing a friend, remove their presence entry and refresh the conversation list and snapshot. The other participant will need to refresh their state through the existing REST flow until real-time friendship-change notifications are implemented. Render presence only for users still in the local accepted-friends list.

## 14. End-to-end UI flows

| User action | Frontend behavior |
|---|---|
| Open authenticated app | Connect socket, request presence snapshot |
| Open Messages | GET conversations; display latest previews |
| Select conversation | GET history using `friend.id`; read presence store |
| Start chat from Friends | GET history; allow empty conversation |
| Send first message | POST; store returned conversation ID and message |
| Send subsequent message | POST; append returned message and update preview |
| Scroll upward | GET older page with `before`; prepend messages |
| Friend connects/disconnects | Apply `presence:update` to shared store |
| Reconnect | Refresh presence, conversation list and open history as needed |
| Unfriend | Refresh friends and conversations; close removed chat |
