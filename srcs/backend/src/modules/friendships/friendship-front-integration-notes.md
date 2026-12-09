# Friendship Management — BE-03.4

## 1. Overview

The Friendship module manages social relationships between users in Transcendence.

It provides authenticated APIs for sending and managing friend requests, maintaining friendships, and retrieving friends and pending requests.

**Base URL:**

`/api/v1/friendships`

**Authentication:** All endpoints require an authenticated user session.

---

## 2. Frontend API Reference — READ FIRST

The following endpoints are available for frontend integration.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/v1/friendships` | Send a friend request |
| PATCH | `/api/v1/friendships/accept` | Accept an incoming request |
| DELETE | `/api/v1/friendships/reject` | Reject an incoming request |
| DELETE | `/api/v1/friendships/cancel` | Cancel an outgoing request |
| DELETE | `/api/v1/friendships/remove` | Remove an accepted friend |
| GET | `/api/v1/friendships/friends` | Retrieve the current user's friends |
| GET | `/api/v1/friendships/requests/incoming` | Retrieve incoming pending requests |
| GET | `/api/v1/friendships/requests/outgoing` | Retrieve outgoing pending requests |

### 2.1 Send a friend request

`POST /api/v1/friendships`

Request body:

```json
{
  "receiverId": "3"
}
```

Success — `201 Created`:

```json
{
  "message": "Friend request sent successfully.",
  "friendship": {
    "id": "1",
    "requester_id": "2",
    "adresse_id": "3",
    "status": "PENDING"
  }
}
```

If the other user has already sent a pending request, the existing request is automatically accepted. Response: `200 OK`.

### 2.2 Accept an incoming request

`PATCH /api/v1/friendships/accept`

Request body:

```json
{
  "friendshipId": "1"
}
```

Success — `200 OK`:

```json
{
  "message": "Friend request accepted successfully.",
  "friendship": {
    "id": "1",
    "status": "ACCEPTED"
  }
}
```

Only the recipient can accept the request.

### 2.3 Reject an incoming request

`DELETE /api/v1/friendships/reject`

Request body:

```json
{
  "friendshipId": "1"
}
```

Success — `200 OK`:

```json
{
  "message": "Friend request rejected successfully."
}
```

Only the recipient can reject the request. The database record is deleted.

### 2.4 Cancel an outgoing request

`DELETE /api/v1/friendships/cancel`

Request body:

```json
{
  "friendshipId": "1"
}
```

Success — `200 OK`:

```json
{
  "message": "Friend request canceled successfully."
}
```

Only the original requester can cancel the request. The database record is deleted.

### 2.5 Remove an accepted friendship

`DELETE /api/v1/friendships/remove`

Request body:

```json
{
  "friendshipId": "1"
}
```

Success — `200 OK`:

```json
{
  "message": "Friendship removed successfully."
}
```

Either participant can remove the friendship.

### 2.6 Retrieve friends

`GET /api/v1/friendships/friends`

Success:

```json
{
  "friends": [
    {
      "id": "3",
      "username": "user2",
      "display_name": null,
      "avatar_file_id": null
    }
  ]
}
```

Returns all accepted friends of the authenticated user.

### 2.7 Retrieve incoming requests

`GET /api/v1/friendships/requests/incoming`

Success:

```json
{
  "incomingRequests": [
    {
      "id": "2",
      "username": "user1",
      "display_name": "Rida Test",
      "avatar_file_id": null,
      "friendship_id": "1"
    }
  ]
}
```

Returns users who have sent pending requests to the authenticated user.

### 2.8 Retrieve outgoing requests

`GET /api/v1/friendships/requests/outgoing`

Success:

```json
{
  "outgoingRequests": [
    {
      "id": "3",
      "username": "user2",
      "display_name": null,
      "avatar_file_id": null,
      "friendship_id": "1"
    }
  ]
}
```

Returns users who have received pending requests from the authenticated user.

---

## 3. Frontend Integration Notes

### Authentication

All endpoints require the existing authenticated session. The frontend should use the project's established cookie/session and CSRF handling.

### Friendship ID versus User ID

These are different identifiers:

- `receiverId`: ID of the user receiving a new request.
- `friendshipId`: ID of the relationship record, returned when a request is created or retrieved.

Use `friendshipId` for accepting, rejecting, cancelling, and removing relationships.

### Relationship states

| Status | Meaning | Frontend behavior |
|---|---|---|
| PENDING | Request awaiting response | Show pending request actions |
| ACCEPTED | Users are friends | Show friend actions |

Rejected and cancelled requests are deleted. They do not have persistent `REJECTED` or `CANCELLED` statuses.

### Suggested frontend usage

- **User profile:** Send request, show pending state, or show remove-friend action.
- **Incoming requests:** Display incoming requests with Accept and Reject actions.
- **Outgoing requests:** Display outgoing requests with Cancel action.
- **Friends list:** Display accepted friends.
- **Chat:** Direct conversations should be restricted to users with an accepted friendship.

---

## 4. Architecture

The module follows the project's established layered architecture:

**Routes → Controllers → Services → Repositories → PostgreSQL**

### Routes
Define HTTP endpoints and apply authentication middleware.

### Controllers
Handle HTTP requests and responses, retrieve the authenticated user's ID, validate required request data, and call service functions.

### Services
Contain friendship business logic, enforce permissions, validate relationship states, and coordinate repository operations.

### Repositories
Execute SQL queries and interact directly with PostgreSQL.

---

## 5. Database Design

### friendships table

| Column | Type | Description |
|---|---|---|
| id | BIGINT | Primary key |
| requester_id | BIGINT | User who initiated the request |
| adresse_id | BIGINT | User who received the request |
| status | VARCHAR(50) | PENDING or ACCEPTED |
| created_at | TIMESTAMPTZ | Creation timestamp |
| updated_at | TIMESTAMPTZ | Last update timestamp |

### Constraints

- Both user IDs reference `users(id)`.
- User deletion automatically removes associated friendships through `ON DELETE CASCADE`.
- Users cannot send friend requests to themselves.
- Only `PENDING` and `ACCEPTED` are valid statuses.
- A unique index on the normalized user pair prevents duplicate relationships regardless of request direction.

---

## 6. Business Logic

### Sending a friend request

1. Verify that requester and recipient are different users.
2. Check whether a friendship already exists between them.
3. If no relationship exists, create a PENDING request.
4. If the relationship is already ACCEPTED, return a conflict.
5. If the same user already has a pending outgoing request, return a conflict.
6. If the recipient has already sent a pending request in the opposite direction, automatically accept the existing request.

### Accepting a request

- Only the recipient can accept an incoming request.
- The request must have PENDING status.
- Its status changes to ACCEPTED.
- The original requester and recipient remain unchanged.

### Rejecting a request

- Only the recipient can reject an incoming request.
- The request must be PENDING.
- The friendship record is deleted.

### Cancelling a request

- Only the original requester can cancel an outgoing request.
- The request must be PENDING.
- The friendship record is deleted.

### Removing a friend

- Either participant can remove an accepted friendship.
- The relationship must have ACCEPTED status.
- The friendship record is deleted.

Removing a friendship does not automatically delete existing chat history. Chat access after friendship removal is a separate policy for the Chat module.

---

## 7. Error Handling

The module uses the shared `AppError` class and centralized error middleware.

| HTTP status | Meaning |
|---|---|
| 400 | Invalid request or self-friend request |
| 401 | Authentication required |
| 403 | User is not authorized |
| 404 | Friendship or request not found |
| 409 | Conflicting relationship or invalid friendship state |
| 500 | Unexpected server error |

Example errors:
- Cannot send a friend request to yourself.
- Friendship already exists between these users.
- Friend request already sent.
- Friend request is not pending.
- You are not authorized to remove this friend.
- Friendship not found.

---

## 8. Security

The friendship router applies authentication middleware to all endpoints.

The authenticated user's ID is obtained from `req.user.id`, rather than trusting a user ID supplied by the client.

The service layer verifies ownership and permissions before allowing users to:
- Accept incoming requests.
- Reject incoming requests.
- Cancel outgoing requests.
- Remove accepted friendships.

---

## 9. Integration with Other Modules

### Users module

The friendship module retrieves user profile information:
- User ID.
- Username.
- Display name.
- Avatar file ID.

### Chat module

The Chat module must check whether two users have an ACCEPTED friendship before creating a new direct conversation.

This check belongs in the Chat service layer, not in the friendship controller.

Existing conversations and message history are not automatically deleted when a friendship is removed.

---

## 10. Testing and Verification

The module was manually tested using authenticated API requests and PostgreSQL verification.

| Test | Result |
|---|---|
| Send friend request | Passed |
| Prevent self-request | Passed |
| Automatically accept reverse request | Passed |
| Prevent duplicate friendship records | Passed |
| List friends from both directions | Passed |
| Retrieve incoming requests | Passed |
| Retrieve outgoing requests | Passed |
| Reject incoming request | Passed |
| Remove accepted friendship | Passed |
| Prevent unauthorized friendship removal | Passed |
| Prevent accepting an already accepted request | Passed |

The dedicated successful accept endpoint and outgoing cancellation endpoint have not yet been independently verified.

---

## 11. Implementation Summary

The Friendship module provides the backend foundation for user-to-user social relationships in Transcendence.

It implements:
- PostgreSQL friendship storage.
- Repository-based database operations.
- Service-layer business rules.
- Authenticated REST API endpoints.
- Mutual friendship handling.
- Request lifecycle management.
- Relationship ownership and authorization checks.
- Friend and request listing.

**Commit:** `[BE-3.4] Implement friendship management`

**Module:** `src/modules/friendships/`

**Integration dependency:** Dev B's Chat module must enforce accepted friendship checks before creating new direct conversations.