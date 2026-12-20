# Notifications — Frontend Integration

## 1. Overview

Notifications are persistent, private records of business events. PostgreSQL is the source of truth; Socket.IO delivers live updates to all connected devices belonging to the recipient. Offline users can retrieve notifications later through REST.

Base URL: `/api/v1/notifications`

| Method | Relative path | Success | Purpose |
|---|---|---|---|
| GET | `/` | 200 | List notifications (cursor pagination) |
| GET | `/unread-count` | 200 | Retrieve total unread count |
| PATCH | `/:notificationId/read` | 200 | Mark one notification as read |
| PATCH | `/read-all` | 200 | Mark all notifications as read |
| DELETE | `/:notificationId` | 204 | Permanently delete one notification |

There is no public POST endpoint. Notifications are created internally by business services.

## 2. Authentication and permissions

REST and Socket.IO use the existing `access_token` cookie. Use the existing authenticated HTTP client and shared Socket.IO connection. For cross-origin requests, include credentials as required by the existing configuration.

The backend obtains the user ID from authentication. Do not send a recipient ID in requests. Every user can list, read and delete only their own notifications. OWNER, MODERATOR, MEMBER and global roles do not grant access to another user's notifications.

## 3. Notification object

```ts
type NotificationType =
  | "WORKSPACE_ADDED"
  | "WORKSPACE_REMOVED"
  | "WORKSPACE_ROLE_CHANGED"
  | "TASK_ASSIGNED"
  | "TASK_UNASSIGNED"
  | "DIRECT_MESSAGE";

type NotificationEntityType = "WORKSPACE" | "TASK" | "CONVERSATION";

interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  entityType: NotificationEntityType | null;
  entityId: string | null;
  message: string;
  isRead: boolean;
  createdAt: string;
}

interface NotificationHistory {
  notifications: Notification[];
  pagination: {
    hasMore: boolean;
    nextCursor: string | null;
  };
}
```

The unions above describe the currently integrated events only. Handle unknown types gracefully for future extensions. The backend types live in `modules/notifications/types/notification.types.ts`, not in the shared package.

Example:

```json
{
  "id": "106",
  "userId": "12",
  "type": "TASK_ASSIGNED",
  "entityType": "TASK",
  "entityId": "45",
  "message": "You were assigned the task \"Implement chat\".",
  "isRead": false,
  "createdAt": "2026-12-18T10:00:00.000Z"
}
```

`userId` is the recipient, not the actor. The actor ID is not persisted or returned. Render `message` as plain text, not HTML.

## 4. GET — Notification history

`GET /api/v1/notifications`

| Query parameter | Type | Default | Rules |
|---|---|---|---|
| `limit` | integer | 20 | 1–100 |
| `before` | string | omitted | Positive BIGINT notification ID; exclusive cursor |
| `unreadOnly` | string | `false` | `true` or `false` |

Example: `GET /api/v1/notifications?limit=20&unreadOnly=true`

Response — `200 OK`:

```json
{
  "data": {
    "notifications": [
      {
        "id": "106",
        "userId": "12",
        "type": "TASK_ASSIGNED",
        "entityType": "TASK",
        "entityId": "45",
        "message": "You were assigned the task \"Implement chat\".",
        "isRead": false,
        "createdAt": "2026-12-18T10:00:00.000Z"
      }
    ],
    "pagination": {
      "hasMore": true,
      "nextCursor": "106"
    }
  }
}
```

The example illustrates a page with `limit=1`. Results are ordered by ID descending. For the next page use `?limit=1&before=106` (and retain the same unread filter). Stop when `hasMore` is false. Reset pagination when switching filters. Deduplicate by ID when merging pages or live events. Cursors are not offsets or page numbers. Pagination is not a frozen snapshot of concurrent changes.

Empty result: `{"data":{"notifications":[],"pagination":{"hasMore":false,"nextCursor":null}}}`.

## 5. GET — Unread count

`GET /api/v1/notifications/unread-count`

No parameters or body. Response — `200 OK`:

```json
{"data":{"unreadCount":3}}
```

The count includes all unread notifications, not just the currently loaded page. Zero is a valid result. Use this endpoint for the notification badge.

## 6. PATCH — Mark one notification as read

`PATCH /api/v1/notifications/106/read`

No body. Response — `200 OK`:

```json
{"data":{"id":"106","isRead":true}}
```

Repeated requests for an existing owned notification succeed even if it was already read. Missing or other users' notifications return 404. The notification is not deleted. Remove it from an unread-only list after success.

## 7. PATCH — Mark all notifications as read

`PATCH /api/v1/notifications/read-all`

No body. Response — `200 OK`:

```json
{"data":{"updatedCount":5}}
```

`updatedCount` is the number of rows that changed from unread to read, including notifications outside the loaded page. Zero is valid. A concurrently arriving notification may remain unread; refresh the list and count rather than assuming the count is always zero.

## 8. DELETE — Delete a notification

`DELETE /api/v1/notifications/106`

No body. Response — `204 No Content`. Do not call `response.json()` on success.

Deletion is permanent and does not delete the referenced task, workspace or conversation. Deleting an unread notification affects the unread count. Repeating a successful deletion returns 404.

## 9. Errors and edge cases

| Status | Error code (where defined) | Meaning |
|---|---|---|
| 400 | `INVALID_PAGINATION` | Invalid history query parameters |
| 400 | `INVALID_NOTIFICATION_ID` | Malformed ID or ID outside positive BIGINT range |
| 401 | Existing authentication error | Missing, invalid or expired authentication |
| 404 | `NOTIFICATION_NOT_FOUND` | Notification missing or not owned by requester |
| 500 | Existing server error | Unexpected backend/database failure |

Use the application's existing error response format. An inaccessible notification deliberately returns 404 rather than revealing its existence. There is no mark-unread or delete-all endpoint.

## 10. When notifications are generated

| Type | Recipient | Entity type / ID | Trigger |
|---|---|---|---|
| `WORKSPACE_ADDED` | Added member | WORKSPACE / workspace ID | Successful membership insertion |
| `WORKSPACE_REMOVED` | Removed member | WORKSPACE / workspace ID | Successful membership removal |
| `WORKSPACE_ROLE_CHANGED` | Affected member | WORKSPACE / workspace ID | Actual role transition |
| `TASK_ASSIGNED` | New assignee | TASK / task ID | Assigned task creation or assignment change |
| `TASK_UNASSIGNED` | Previous assignee | TASK / task ID | Explicit unassignment or reassignment |
| `DIRECT_MESSAGE` | Message receiver | CONVERSATION / conversation ID | Successfully persisted direct message |

Self-notifications are suppressed: the actor does not receive a notification for their own action affecting themselves. Failed or rolled-back operations do not generate notifications. Existing workspace and task permissions remain unchanged (see `membersDOC.md` and `taskDOC.md`).

### Task assignment transitions

| Previous assignee | New assignee | Generated notifications before self-suppression |
|---|---|---|
| None | A | TASK_ASSIGNED to A |
| A | None | TASK_UNASSIGNED to A |
| A | B | TASK_UNASSIGNED to A; TASK_ASSIGNED to B |
| A | A | None |
| None | None | None |

The task update repository CTE returns the previous assignee alongside the update result, allowing the service to compare persisted assignment states. The previous assignee is internal integration data; the notification contract does not require the frontend to supply it. Existing optimistic locking remains in effect; a failed version check creates no notification. Title/status/priority-only changes do not trigger assignment notifications.

Workspace removal generates one removal notification, not a separate unassignment notification for every automatically unassigned task. Keep handling `workspace:access_revoked` independently: it controls live workspace access, while notifications provide persistent history.

Direct messages generate one notification per message regardless of online status. The notification contains generic text rather than private message content. The frontend may suppress a toast while the relevant conversation is open. Message delivery and notification delivery are separate concerns.

No notifications are generated for workspace chat, typing, presence, task deletion or unchanged assignments/roles.

## 11. Socket.IO events

Use the existing authenticated socket connection described in `realtimeDOC.md`. The server automatically joins each authenticated socket to its personal room `user:<userId>`. No new join request, client-to-server event or acknowledgement is needed for notifications.

All events below are server → client, emitted after the relevant database operation commits. All connected tabs/devices of the recipient receive them, including the tab initiating a REST mutation.

| Event | Payload | Meaning |
|---|---|---|
| `notification:new` | Full `Notification` object (no `data` wrapper) | New persistent notification |
| `notification:read` | `{"id":"106"}` | Notification marked read |
| `notification:read_all` | `{"updatedCount":5}` | Bulk read operation completed |
| `notification:deleted` | `{"id":"106"}` | Notification deleted |

Example listeners (adapt to your state/query library):

```ts
socket.on("notification:new", (notification) => {
  upsertNotification(notification);
  invalidateUnreadCount();
});
socket.on("notification:read", ({ id }) => {
  markCachedNotificationRead(id);
  invalidateUnreadCount();
});
socket.on("notification:read_all", () => {
  invalidateNotificationHistory();
  invalidateUnreadCount();
});
socket.on("notification:deleted", ({ id }) => {
  removeCachedNotification(id);
  invalidateUnreadCount();
});
```

These state functions are illustrative frontend helpers, not existing backend APIs. Register listeners once and remove the same handlers on cleanup. Use ID-based upserts, not unconditional appends. Read and delete updates must be safe to apply repeatedly. For the most reliable behavior, invalidate/refetch history on all events as well as updating the cache immediately.

## 12. Navigation

Use `type`, `entityType` and `entityId` to choose a destination. Exact frontend routes are up to the frontend implementation.

| Entity | Suggested behavior |
|---|---|
| WORKSPACE | Open workspace when accessible; for removal, refresh workspace list and navigate to a safe page |
| TASK | Locate task in accessible workspace data; the payload contains task ID, not workspace ID |
| CONVERSATION | Resolve conversation using the conversation list; direct-message endpoints use friend ID, not conversation ID |
| Null or unknown | Display text without requiring navigation |

Notifications are historical records. Referenced entities may have been deleted or access revoked. Handle 403/404 gracefully. Do not assume a notification grants permission to its target. There is no new task-by-ID lookup endpoint introduced by this module.
