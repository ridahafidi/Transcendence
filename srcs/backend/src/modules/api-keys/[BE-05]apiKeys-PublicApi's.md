# API Keys & Public API

## Overview

Nexa provides two separate authentication mechanisms:

- **JWT authentication:** Used by authenticated users to manage their personal API keys.
- **API key authentication:** Used by external applications or backend services to access the public API.

The two mechanisms are intentionally separated. API keys do not replace JWT authentication, and public API requests do not require a user login session.

### Architecture

```text
                         NEXA BACKEND
                              |
                 +------------+------------+
                 |                         |
          PRIVATE API                 PUBLIC API
          /api/v1                     /api/public/v1
                 |                         |
          JWT Authentication        API Key Authentication
                 |                         |
          User Account              Identify API Key Owner
                 |                         |
          API Key Management        Rate Limiting
                 |                         |
          Create / List / Revoke    Public Endpoints
                                           |
                                      Public Profile
```

## 1. API Key Management

All API key management endpoints require an authenticated user session.

Authentication uses the existing JWT access token stored in an HttpOnly cookie.

### Base URL

```text
/api/v1/api-keys
```

### Available endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/api-keys` | Create an API key |
| GET | `/api/v1/api-keys` | List the authenticated user's API keys |
| DELETE | `/api/v1/api-keys/:apiKeyId` | Revoke an API key |

### 1.1 Create an API key

**Request**

```http
POST /api/v1/api-keys
Content-Type: application/json
Cookie: access_token=<JWT>
```

```json
{
  "name": "My Application"
}
```

The `name` identifies the API key in the user's dashboard.

**Successful response — 201 Created**

```json
{
  "message": "API key created successfully.",
  "apiKey": "nexa_<generated-secret>"
}
```

#### How API keys are generated

The backend:

1. Generates 32 cryptographically secure random bytes.
2. Converts the bytes into hexadecimal.
3. Adds the `nexa_` prefix.
4. Hashes the complete key using SHA-256.
5. Stores the hash in the database.
6. Returns the original key to the user only when it is created.

The database never needs to store the original API key.

**Important:** The raw API key is shown only once. The frontend must display it immediately and give the user an opportunity to copy it. It cannot retrieve the original key later.

### 1.2 List API keys

**Request**

```http
GET /api/v1/api-keys
Cookie: access_token=<JWT>
```

**Successful response — 200 OK**

```json
{
  "message": "API keys retrieved successfully.",
  "apiKeys": [
    {
      "id": "1",
      "name": "My Application",
      "last_used_at": null,
      "rate_limit_per_min": 60,
      "revoked_at": null,
      "created_at": "2026-12-07T19:03:34.000Z"
    }
  ]
}
```

The list endpoint returns API key metadata, not the raw secret or its hash.

The frontend can use this information to display:

- API key name
- Creation date
- Last usage date
- Rate limit
- Revocation status

### 1.3 Revoke an API key

**Request**

```http
DELETE /api/v1/api-keys/1
Cookie: access_token=<JWT>
```

**Successful response — 200 OK**

```json
{
  "message": "API key revoked successfully."
}
```

Revocation is restricted to the authenticated owner of the key.

A revoked key cannot authenticate against the public API anymore.

---

## 2. Public API

The public API uses API key authentication instead of JWT authentication.

### Base URL

```text
/api/public/v1
```

Every request must include the API key in the `x-api-key` HTTP header.

### Available endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/public/v1/me` | Retrieve the profile associated with the API key |
| GET | `/api/public/v1/workspaces` | List the API key owner's workspaces |

### 2.1 Get the API key owner's profile

**Request**

```http
GET /api/public/v1/me
x-api-key: nexa_<your-api-key>
```

No JWT cookie is required.

**Successful response — 200 OK**

```json
{
  "id": "40",
  "username": "public_api_test_1207",
  "displayName": null,
  "bio": null,
  "createdAt": "2026-12-07T19:02:54.520Z"
}
```

The endpoint identifies the owner through the API key and retrieves their profile.

The public response deliberately excludes private account information such as:

- Email address
- Password hash
- Global role
- Badge color
- Account activation status
- Avatar file ID

Only the fields explicitly selected by the public controller are returned.

### 2.2 List the API key owner's workspaces

```http
GET /api/public/v1/workspaces?page=1&limit=8&filter=with_tasks&sort=recent
x-api-key: nexa_<your-api-key>
```

The endpoint returns the API key owner's workspaces using the same paginated
response shape as `GET /api/v1/workspaces`. Supported query parameters:

| Parameter | Default | Accepted values |
|---|---|---|
| `page` | `1` | Integer greater than or equal to 1 |
| `limit` | `8` | Integer from 1 to 50 |
| `filter` | `all` | `all`, `with_tasks`, `without_tasks` |
| `sort` | `recent` | `recent`, `name`, `tasks` |

`with_tasks` and `without_tasks` filter by whether a workspace has any tasks.
`recent` sorts by creation time descending, `name` sorts alphabetically
case-insensitively, and `tasks` sorts by task count descending. Invalid query
parameters return HTTP `400` with:

```json
{
  "message": "Invalid workspace query parameters."
}
```

---

## 3. API Key Authentication Workflow

The public API authentication middleware performs the following operations:

```text
Incoming HTTP Request
         |
         v
Read x-api-key Header
         |
         v
Is the API key present?
         |
     +---+---+
     |       |
    No      Yes
     |       |
   401       v
       Hash the received key
               |
               v
       Find matching API key
       in the database
               |
          +----+----+
          |         |
       Invalid    Valid
          |         |
         401        v
             Check key is not revoked
             and owner is active
                       |
                       v
               Update last_used_at
                       |
                       v
               Attach API key owner
               to the request
                       |
                       v
                 Rate Limiter
                       |
                       v
                 Public Controller
```

### Important implementation details

- API keys are generated using Node.js cryptographic random bytes.
- The database stores SHA-256 hashes rather than raw keys.
- Authentication hashes the incoming key before looking it up.
- Revoked keys are rejected.
- Keys belonging to inactive users are rejected.
- The middleware updates `last_used_at` after successful authentication.
- The authenticated API key information is attached to `req.apiKey`.

The public controller uses `req.apiKey.user_id` to identify the account associated with the key.

---

## 4. Rate Limiting

The public API has a rate limiter based on the authenticated API key.

Current configuration:

| Setting | Value |
|---|---|
| Time window | 60 seconds |
| Default limit | 60 requests |
| Rate-limit identity | API key ID |
| Response when exceeded | 429 Too Many Requests |

The configured rate limit is read from `rate_limit_per_min` for each API key.

The response includes standard rate-limit headers:

```http
RateLimit-Policy: 60;w=60
RateLimit-Limit: 60
RateLimit-Remaining: 59
RateLimit-Reset: 60
```

When the limit is exceeded:

**429 Too Many Requests**

```json
{
  "message": "Too many requests. Please try again later."
}
```

Rate limiting is applied after API key authentication.

---

## 5. Frontend Integration

The frontend has two responsibilities:

1. Allow authenticated users to manage their API keys.
2. Allow the application backend to consume the public API.

These responsibilities should be kept separate.

### 5.1 API key management UI

A possible API key management page could contain:

```text
+------------------------------------------+
| API Keys                                 |
|                                          |
| Manage keys used by your applications.  |
|                                          |
| [ Create API Key ]                       |
|                                          |
| Name             Last Used      Actions  |
|                                          |
| My Application   Never          Revoke   |
| External App     2 min ago      Revoke   |
+------------------------------------------+
```

#### Creating a key

Frontend workflow:

1. The user opens the API Keys page.
2. The frontend sends a POST request to `/api/v1/api-keys`.
3. The browser includes the existing JWT cookie.
4. The user receives the generated API key.
5. The frontend displays the raw key once.
6. The user copies and stores it securely.
7. The frontend refreshes the API key list.

Example using `fetch`:

```javascript
const response = await fetch("/api/v1/api-keys", {
  method: "POST",
  credentials: "include",
  headers: {
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    name: "My Application"
  })
});

const data = await response.json();

if (!response.ok) {
  throw new Error(data.message || "Failed to create API key");
}

// Display data.apiKey once.
// Never store the raw key in localStorage.
```

The `credentials: "include"` option ensures that the browser sends the authentication cookie.

#### Listing keys

```javascript
const response = await fetch("/api/v1/api-keys", {
  method: "GET",
  credentials: "include"
});

const data = await response.json();

if (!response.ok) {
  throw new Error(data.message || "Failed to retrieve API keys");
}

console.log(data.apiKeys);
```

The frontend displays the metadata returned by the backend.

It cannot display the original API key again because the backend stores only its hash.

#### Revoking a key

```javascript
const response = await fetch(`/api/v1/api-keys/${apiKeyId}`, {
  method: "DELETE",
  credentials: "include"
});

const data = await response.json();

if (!response.ok) {
  throw new Error(data.message || "Failed to revoke API key");
}
```

After successful revocation, refresh the list to update the UI.

### 5.2 Consuming the public API

**Security recommendation: call the public API from your application backend, not directly from browser JavaScript.**

An API key included in frontend JavaScript, browser storage, or a browser request can be inspected by users. It is therefore not a safe place to store a private API key.

Recommended architecture:

```text
USER'S BROWSER
      |
      | Normal frontend request
      v
YOUR APPLICATION BACKEND
      |
      | Adds x-api-key header
      v
NEXA PUBLIC API
      |
      | Authenticates API key
      v
PUBLIC PROFILE RESPONSE
      |
      v
YOUR APPLICATION BACKEND
      |
      v
USER'S BROWSER
```

Store the API key in your application backend's environment variables or secret manager.

Example backend environment variable:

```env
NEXA_API_KEY=nexa_your_secret_key
NEXA_API_BASE_URL=http://localhost:3000/api/public/v1
```

Example server-side JavaScript integration:

```javascript
const response = await fetch(
  `${process.env.NEXA_API_BASE_URL}/me`,
  {
    method: "GET",
    headers: {
      "x-api-key": process.env.NEXA_API_KEY
    }
  }
);

const data = await response.json();

if (!response.ok) {
  throw new Error(data.message || "Nexa API request failed");
}

console.log(data);
```

The frontend then communicates with your own backend endpoint, which returns only the data your application needs.

**Never:**

- Hardcode an API key in frontend source code.
- Commit an API key to Git.
- Put an API key in a URL or query parameter.
- Store a private API key in `localStorage` or `sessionStorage`.
- Expose an API key in browser network requests.

If a key is exposed, revoke it and create a replacement.

---

## 6. Error Responses

The following responses are relevant to the implemented public API authentication flow.

| HTTP status | Meaning |
|---|---|
| 401 | API key is missing |
| 401 | API key is invalid, revoked, or its owner is inactive |
| 404 | User profile not found |
| 429 | Rate limit exceeded |
| 500 | Unexpected server error |

Examples:

**Missing API key**

```json
{
  "message": "API key is required."
}
```

**Invalid API key**

```json
{
  "message": "Invalid API key."
}
```

**Profile not found**

```json
{
  "message": "User not found."
}
```

**Rate limit exceeded**

```json
{
  "message": "Too many requests. Please try again later."
}
```

---

## 7. Database

The implementation uses the existing `api_keys` table.

The repository handles:

- Creating API keys
- Finding API keys by their hash
- Listing API keys belonging to a user
- Updating last usage timestamps
- Revoking keys

The API key is associated with its owner through `user_id`.

Conceptually:

```text
users
  |
  | 1
  |
  | N
  |
api_keys
```

The API key record contains the information required for authentication and management, including its name, hash, owner, rate limit, usage timestamp, creation timestamp, and revocation timestamp.

---

## 8. Implemented Project Structure

The implementation was added under the existing API keys module without replacing the existing authentication or user modules.

```text
src/
├── app.ts
│
└── modules/
    └── api-keys/
        ├── controllers/
        │   ├── api-key.controller.ts
        │   └── public-user.controller.ts
        │
        ├── middlewares/
        │   ├── api-key-authenticate.ts
        │   └── api-key-rate-limit.ts
        │
        ├── repositories/
        │   └── api-key.repository.ts
        │
        ├── routes/
        │   ├── api-key.routes.ts
        │   └── public-api.routes.ts
        │
        └── services/
            └── api-key.service.ts
```

### Route registration

In `app.ts`:

```typescript
app.use('/api/v1/api-keys', apiKeyRoutes);
app.use('/api/public/v1', publicApiRoutes);
```

This keeps private API key management and public API consumption in separate route namespaces.

---

## 9. Testing and Verification

The implementation was manually tested using `curl`.

| Test | Expected result | Verified |
|---|---:|---|
| Register test account | 201 | Yes |
| Login with JWT | 200 | Yes |
| Create API key | 201 | Yes |
| List API keys | 200 | Yes |
| Revoke API key | 200 | Yes |
| Request public endpoint without key | 401 | Yes |
| Request with invalid key | 401 | Yes |
| Request with valid key | 200 | Yes |
| Rate-limit headers | Present | Yes |

The successful public API test returned the profile associated with the API key owner.

The rate limiter also returned the expected headers, including the configured limit and remaining request count.

---

## 10. Current Scope and Future Improvements

### Implemented

- API key generation
- Secure random key generation
- SHA-256 hashing before database storage
- API key creation
- API key listing
- Owner-restricted API key revocation
- API key authentication middleware
- Inactive-user and revoked-key checks
- Last-used timestamp tracking
- Per-key rate limiting
- Separate public API namespace
- Public profile endpoint
- Public response field filtering

### Not yet implemented or not verified

These should not be considered existing features:

- API key expiration
- API key scopes or granular permissions
- Multiple public endpoints beyond `/me`
- API usage analytics dashboard
- Configurable rate limits through the frontend
- API key rotation endpoint
- Dedicated API documentation through Swagger
- Dedicated API key integration test suite

---

## Summary

The Nexa API key system provides a separate authentication layer for external applications while preserving the existing JWT-based user authentication.

Users authenticate with JWT to create, list, and revoke their API keys. External applications authenticate with an API key through the `x-api-key` header.

The backend validates the key, identifies its owner, applies rate limiting, and allows access to explicitly exposed public endpoints.

This separation provides a foundation for safely exposing selected Nexa functionality to external applications without exposing private user-management endpoints.
