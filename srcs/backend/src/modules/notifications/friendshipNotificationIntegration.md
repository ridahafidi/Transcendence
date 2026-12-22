# Friendship notifications — Backend integration

## 1. Scope

The notification module and personal Socket.IO rooms already exist. Add notifications to the friendship service only; no new notification routes, socket handlers, event interfaces or database migrations are needed.

| Successful operation | Notification type | Recipient |
|---|---|---|
| Create a pending request | `FRIEND_REQUEST` | Request receiver |
| Accept a pending request | `FRIEND_REQUEST_ACCEPTED` | Original requester |
| Reverse request auto-acceptance | `FRIEND_REQUEST_ACCEPTED` | Original requester |

## 2. Imports

```ts
import { createNotification } from
  "@/modules/notifications/services/notification.service";
import { emitNewNotification } from
  "@/realtime/emitters/notification.emitter";
import type { Notification } from
  "@/modules/notifications/types/notification.types";
```

## 3. New friend request

After successfully inserting a new PENDING friendship, before COMMIT:

```ts
notification = await createNotification({
  userId: targetUserId,
  actorId: requesterId,
  type: "FRIEND_REQUEST",
  entityType: "FRIENDSHIP",
  entityId: friendship.id,
  message: `${requester.username} sent you a friend request.`,
}, client);
```

The INSERT must return the friendship ID as a string (`RETURNING id::TEXT AS id`, alongside existing fields).

## 4. Accept friend request

After successfully transitioning PENDING to ACCEPTED, before COMMIT:

```ts
notification = await createNotification({
  userId: friendship.requesterId,
  actorId: acceptingUserId,
  type: "FRIEND_REQUEST_ACCEPTED",
  entityType: "FRIENDSHIP",
  entityId: friendship.id,
  message: `${acceptingUser.username} accepted your friend request.`,
}, client);
```

Use the same acceptance logic for reverse-request auto-acceptance. The actor is the user sending the reverse request; the recipient is the original requester. Do not also create a FRIEND_REQUEST notification in that branch.

Ensure the acceptance UPDATE only affects a pending request belonging to the accepting user. Example SQL (adapt existing repository):

```sql
UPDATE friendships
SET status = 'ACCEPTED'
WHERE id = $1
  AND adresse_id = $2
  AND status = 'PENDING'
RETURNING id::TEXT AS id,
          requester_id::TEXT AS "requesterId";
```

`adresse_id` is the spelling in the current database schema. Only create a notification when the transition actually succeeds. Preserve existing authorization, uniqueness checks and error behavior.

## 5. Transaction and Socket.IO

Use the same PoolClient for the friendship mutation and notification insertion. If the friendship repository currently uses `pool.query()`, allow it to accept the transaction client.

Integration pattern (adapt to existing service and return value):

```ts
const client = await pool.connect();
let notification: Notification | null = null;

try {
  await client.query("BEGIN");

  // Existing friendship mutation using client.
  // Set notification using the appropriate snippet above.

  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
}

emitNewNotification(notification);
// Return the original friendship service result.
```

Do not return from the transaction block before reaching the emitter. Do not emit before COMMIT. The emitter accepts null and sends `notification:new` with the full Notification object to `user:<recipientId>`; it already handles synchronous emission errors. Keep existing friendship/presence events unchanged. Offline recipients retrieve notifications through REST.

## 6. Quick tests

- New pending request: exactly one notification to the receiver.
- Acceptance and reverse acceptance: exactly one acceptance notification to the original requester.
- Duplicate request, repeated acceptance, unauthorized request or rollback: no additional notification.
- Recipient's connected tabs receive `notification:new`; unrelated users do not.
- Offline recipient can retrieve the persisted notification.

No notifications are required for rejection, cancellation or friendship removal. Old request notifications may remain as historical records. Once integrated, tell the frontend teammate that these two types use `entityType: "FRIENDSHIP"` and `entityId` equal to the friendship ID; the Friends page should resolve the current relationship state before offering actions.

Note: snippets use illustrative variable names because the current friendship service source was not provided. Adapt to its existing signatures and transaction boundaries rather than replacing its business logic.
