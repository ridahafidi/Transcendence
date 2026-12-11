# BE-02 --- Authentication

## Transcendence Backend Technical Handoff

**Branch / scope:** BE-02 Authentication\
**Document purpose:** Explain the authentication implementation,
decisions, request flows, token lifecycle, security boundaries, and
integration contract so another backend teammate can work on real-time
application features without needing to reverse-engineer the
authentication code first.

**Stack:** Node.js · TypeScript · Express.js · PostgreSQL · `pg`\
**Password hashing:** Argon2id\
**JWT implementation:** `jose`\
**OAuth state:** `express-session`\
**Cookie parsing:** `cookie-parser`

> **Scope boundary:** This document describes BE-02 Authentication only.
> User profile management (BE-03.1) and user settings (BE-03.2) are
> separate tasks and are intentionally not documented as authentication
> features.

------------------------------------------------------------------------

# 1. What BE-02 provides

BE-02 establishes and verifies a user's identity inside Transcendence.
It supports two independent authentication methods:

1.  **Local authentication:** the user registers with an email,
    username, and password, then logs in using their username or email
    and password.
2.  **42 OAuth:** the user authenticates with 42. Transcendence receives
    the OAuth result, identifies or creates the corresponding
    application account, and establishes its own authenticated session.

After either method succeeds, Transcendence issues its own credentials:

-   A short-lived **access JWT**, used to authenticate API requests.
-   A longer-lived **opaque refresh token**, used to obtain a
    replacement access JWT.

The access JWT and refresh token are Transcendence credentials. They are
not the user's 42 access token, 42 password, or 42 session.

## 1.1 The high-level picture

``` mermaid
flowchart TD
    U[User] --> M{Choose authentication method}
    M -->|Local| L[Email or username + password]
    M -->|42| O[42 OAuth authorization]
    L --> V[Backend verifies Argon2id password hash]
    O --> P[Backend validates OAuth state and gets 42 profile]
    V --> S[Create Transcendence refresh-token session]
    P --> S
    S --> J[Sign Transcendence access JWT]
    J --> C[Set HttpOnly authentication cookies]
    C --> A[User is authenticated in Transcendence]
    A --> R[Protected API requests]
```

## 1.2 Authentication is not authorization

Authentication answers: **Who is making this request?**

The authentication middleware verifies the access JWT and attaches the
authenticated user ID to the request.

Authorization answers: **Is this user allowed to perform this
operation?**

Feature modules must still enforce their own permissions. For example, a
real-time game, chat, tournament, or workspace feature must not assume
that a valid JWT automatically grants access to every resource. It must
check ownership, membership, roles, game participation, or other
feature-specific rules.

------------------------------------------------------------------------

# 2. Account model

The application supports two mutually exclusive account types. Account
linking is not implemented.

## 2.1 Local account

A local account is created through the registration endpoint.

``` mermaid
flowchart TD
    A[Registration request] --> B[Validate username, email, password]
    B --> C[Normalize email]
    C --> D[Hash password with Argon2id]
    D --> E[Insert user with password_hash]
    E --> F[Create refresh-token session]
    F --> G[Issue access JWT and cookies]
```

A local account has a non-NULL `users.password_hash`. The stored value
is an Argon2id hash, never the plaintext password.

Local login verifies the submitted password against that hash.

## 2.2 42 OAuth-only account

A 42 OAuth-only account is created through the 42 OAuth flow.

``` mermaid
flowchart TD
    A[User chooses Continue with 42] --> B[42 OAuth authorization]
    B --> C[Backend validates callback and OAuth state]
    C --> D[Backend retrieves 42 profile]
    D --> E[Resolve or create application user]
    E --> F[password_hash remains NULL]
    F --> G[Create refresh-token session]
    G --> H[Issue Transcendence access JWT and cookies]
```

An OAuth-only account has `users.password_hash IS NULL`. It does not
have a local password and cannot use the local password-login endpoint.

The user authenticates with 42; after the callback succeeds,
Transcendence creates its own session and issues its own access and
refresh tokens.

## 2.3 Account rules

  -----------------------------------------------------------------------
  Behavior                Local account           42 OAuth-only account
  ----------------------- ----------------------- -----------------------
  Account creation        Local registration      42 OAuth callback

  `users.password_hash`   Non-NULL Argon2id hash  NULL

  Local email/password    Supported               Rejected
  login                                           

  42 OAuth login          Not required            Supported

  Transcendence access    Issued after login      Issued after OAuth
  JWT                                             

  Transcendence refresh   Issued after login      Issued after OAuth
  token                                           

  Account linking         Not implemented         Not implemented
  -----------------------------------------------------------------------

**Do not confuse these credentials:**

-   A 42 OAuth access token is used by the backend while completing the
    OAuth integration and retrieving the provider profile.
-   The Transcendence access JWT authenticates requests to our API.
-   The Transcendence refresh token renews the application's session.
-   The user's 42 password is never stored by Transcendence.

## 2.4 Database evidence checked during development

The team inspected the database without printing password hashes:

``` sql
SELECT
    u.id,
    u.username,
    u.email,
    CASE
        WHEN u.password_hash IS NULL
            THEN 'OAuth-only (no local password)'
        ELSE 'Has local password'
    END AS password_status
FROM users u
ORDER BY u.id;
```

The seed accounts `admin`, `user1`, `user2`, and `user3` had local
password hashes.

The team separately inspected 42-linked accounts:

``` sql
SELECT
    u.id,
    u.username,
    CASE
        WHEN u.password_hash IS NULL
            THEN 'No local password'
        ELSE 'WARNING: Local password exists'
    END AS password_status
FROM users u
INNER JOIN oauth_accounts oa ON oa.user_id = u.id
WHERE oa.provider = '42'
ORDER BY u.id;
```

The inspected 42 OAuth account `rhafidi` (ID `9`) had **No local
password**. This is the expected state for an OAuth-only account.

These queries are diagnostic checks. They do not expose password hashes
and should not be used to print secrets.

------------------------------------------------------------------------

# 3. API endpoint inventory

## 3.1 Authentication routes

The authentication router is mounted at `/api/v1/auth`.

  ----------------------------------------------------------------------------------
  Method            Endpoint                     Purpose           Authentication
  ----------------- ---------------------------- ----------------- -----------------
  `POST`            `/api/v1/auth/register`      Create a local    Not required
                                                 account and       
                                                 establish a       
                                                 session           

  `POST`            `/api/v1/auth/login`         Authenticate a    Not required
                                                 local account     

  `POST`            `/api/v1/auth/logout`        Revoke the        Requires a valid
                                                 current           refresh-token
                                                 refresh-token     session according
                                                 session and clear to the logout
                                                 cookies           flow

  `POST`            `/api/v1/auth/refresh`       Rotate the        Refresh token
                                                 refresh token and required
                                                 issue a new       
                                                 access JWT        

  `GET`             `/api/v1/auth/42`            Start 42 OAuth    Not required

  `GET`             `/api/v1/auth/42/callback`   Process the 42    OAuth state
                                                 OAuth callback    required

  `GET`             `/api/v1/auth/me`            Return the        Access JWT
                                                 current           required
                                                 authenticated     
                                                 user's            
                                                 authentication    
                                                 profile           

  `GET`             `/api/v1/test/protected`     Protected         Access JWT
                                                 authentication    required
                                                 test endpoint     
  ----------------------------------------------------------------------------------

The API also has operational health endpoints outside the versioned
authentication router:

-   `GET /health`
-   `GET /health/db`

The separate user profile endpoints (`GET /api/v1/me` and
`PATCH /api/v1/me`) belong to BE-03.1, not BE-02.

## 3.2 API versioning

All authentication endpoints are versioned under `/api/v1/auth`. The
configured 42 callback URI must match the redirect URI registered in the
42 application.

For local development, the documented callback is:

`http://localhost:8080/api/v1/auth/42/callback`

The deployed environment must use its own registered HTTPS callback URI.

------------------------------------------------------------------------

# 4. Local registration

**Endpoint:** `POST /api/v1/auth/register`

Registration creates a local account and automatically authenticates the
newly registered user.

## 4.1 Example request

``` json
{
  "username": "test_user_02",
  "email": "test_user_02@example.com",
  "password": "YourStrongPassword123!"
}
```

## 4.2 Validation and normalization

The implemented registration validation includes:

-   Username must satisfy the configured length and character
    restrictions.
-   Email must have a valid format.
-   Password length must be between 12 and 128 characters.
-   Passwords are not trimmed.
-   Email addresses are normalized to lowercase.
-   Username and email are checked for existing accounts.

The exact validation rules should remain defined in the shared/backend
validation schema rather than being independently reimplemented in other
modules.

## 4.3 Password hashing

The submitted plaintext password is passed to Argon2id before the user
is inserted.

Current Argon2id configuration:

``` ts
{
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1
}
```

The database stores the resulting encoded hash in `users.password_hash`.

The plaintext password must never be:

-   Stored in PostgreSQL.
-   Returned in an API response.
-   Written to application logs.
-   Included in error messages.
-   Exposed to another feature module.

## 4.4 Account creation and role assignment

The registration repository explicitly assigns the `USER` global role:

``` sql
INSERT INTO users (
    username,
    email,
    password_hash,
    global_role
)
VALUES ($1, $2, $3, 'USER')
RETURNING
    id,
    username,
    email,
    display_name,
    global_role,
    created_at;
```

The client cannot choose its own global role. A new self-registered
account must never become an administrator by supplying a request field.

## 4.5 Successful registration

On successful registration:

1.  The user row is created.
2.  A refresh-token session is created.
3.  An access JWT is signed.
4.  Authentication cookies are set.
5.  The response returns the public user information, not
    `password_hash`.

Expected status: `201 Created`.

## 4.6 Error behavior

  -----------------------------------------------------------------------
  Status                              Meaning
  ----------------------------------- -----------------------------------
  `400 Bad Request`                   Invalid registration data

  `409 Conflict`                      Username or email already exists

  `500 Internal Server Error`         Unexpected server or infrastructure
                                      failure
  -----------------------------------------------------------------------

PostgreSQL unique-constraint violations (`23505`) are handled so
concurrent requests cannot create duplicate usernames or emails.

------------------------------------------------------------------------

# 5. Local login

**Endpoint:** `POST /api/v1/auth/login`

The login implementation supports authentication using a username or an
email address.

## 5.1 Example request

``` json
{
  "login": "test_user_02",
  "password": "YourStrongPassword123!",
  "rememberMe": false
}
```

`rememberMe` is optional and defaults to `false`.

## 5.2 Login sequence

``` mermaid
sequenceDiagram
    participant FE as Frontend
    participant API as Express API
    participant S as Login Service
    participant DB as PostgreSQL
    participant P as Password Service
    participant T as Token Services

    FE->>API: POST /api/v1/auth/login
    API->>S: Validated login input
    S->>DB: Find user by username or email
    DB-->>S: User record
    S->>S: Check user exists and is active
    S->>S: Check password_hash is not NULL
    S->>P: Verify submitted password
    P-->>S: Match / no match
    S->>T: Create refresh session and access JWT
    T-->>S: Tokens
    S-->>API: Authenticated user and cookie data
    API-->>FE: Success response + Set-Cookie headers
```

## 5.3 Detailed login checks

The backend:

1.  Validates the request body.
2.  Finds the account using the supplied username or email.
3.  Rejects nonexistent or inactive accounts.
4.  Rejects accounts with `password_hash IS NULL`.
5.  Verifies the submitted password against the stored Argon2id hash.
6.  Creates a refresh-token session.
7.  Signs an access JWT.
8.  Sets the authentication cookies.
9.  Returns the public user profile.

The passwordless-account check is essential. A 42 OAuth-only user must
authenticate through 42, not through the local password endpoint.

## 5.4 Generic credential errors

Invalid credentials return a generic response:

``` json
{
  "message": "Invalid username/email or password."
}
```

Expected status: `401 Unauthorized`.

A generic response avoids revealing whether a username or email exists.

## 5.5 Remember Me

  `rememberMe`     Refresh-token lifetime
  -------------- ------------------------
  `false`                          7 days
  `true`                          30 days

The access JWT remains short-lived in both cases. Remember Me affects
the refresh session lifetime, not the access-token lifetime.

------------------------------------------------------------------------

# 6. 42 OAuth

**Start endpoint:** `GET /api/v1/auth/42`\
**Callback endpoint:** `GET /api/v1/auth/42/callback`

The backend uses 42 OAuth to authenticate the user with the 42 provider.
Express session state is used to protect the OAuth callback against
forged or unsolicited authorization responses.

The Express session is used for OAuth state management. It is not the
primary session mechanism for normal Transcendence API requests.

## 6.1 OAuth sequence

``` mermaid
sequenceDiagram
    participant U as User Browser
    participant API as Transcendence API
    participant SES as Express Session
    participant P as 42 OAuth Provider
    participant DB as PostgreSQL
    participant TOK as Transcendence Token Services

    U->>API: GET /api/v1/auth/42
    API->>API: Generate random OAuth state
    API->>SES: Store expected state
    API-->>U: Redirect to 42 authorization page
    U->>P: Authenticate and authorize
    P-->>U: Redirect to callback with code and state
    U->>API: GET /api/v1/auth/42/callback
    API->>SES: Retrieve expected state
    API->>API: Compare returned and stored state
    API->>P: Exchange authorization code
    P-->>API: Provider access token
    API->>P: Retrieve 42 user profile
    P-->>API: 42 profile
    API->>DB: Resolve or create user and OAuth identity
    DB-->>API: Application user
    API->>TOK: Create refresh session and access JWT
    TOK-->>API: Transcendence tokens
    API-->>U: Set Transcendence authentication cookies
    API-->>U: Redirect to the frontend dashboard
```

## 6.2 OAuth steps

1.  The user requests `/api/v1/auth/42`.
2.  The backend generates a cryptographically random OAuth state value.
3.  The state is stored in the Express session.
4.  The browser is redirected to 42.
5.  The user authenticates with 42 and authorizes the application.
6.  42 redirects the browser to the configured callback with an
    authorization code and state.
7.  The backend compares the returned state with the stored state.
8.  The backend exchanges the authorization code for a provider access
    token.
9.  The backend retrieves the user's 42 profile.
10. The backend resolves or creates the corresponding Transcendence user
    and OAuth account.
11. The backend creates a Transcendence refresh-token session.
12. The backend signs a Transcendence access JWT.
13. The backend sets the application's authentication cookies.
14. The backend redirects the browser to the frontend dashboard.

## 6.3 OAuth state protection

The OAuth state value binds the callback to the authentication attempt
initiated by the browser.

The backend must reject a callback if:

-   The state is missing.
-   The stored state is missing.
-   The returned state does not match the stored state.

This prevents an attacker from simply constructing an arbitrary OAuth
callback and having it accepted as the user's login attempt.

## 6.4 OAuth-only account properties

For an OAuth-only account:

-   `users.password_hash` is `NULL`.
-   The user does not have a local password.
-   Local password login is rejected.
-   The user authenticates through 42.
-   After successful OAuth, the backend issues its own JWT and refresh
    token.

The 42 provider access token is used for the provider integration. It is
not the credential that frontend real-time features should use to
authenticate to Transcendence APIs.

------------------------------------------------------------------------

# 7. Access JWT architecture

The access token is a signed JWT used to authenticate API requests.

Implementation uses `jose` and the HS256 signing algorithm.

## 7.1 JWT configuration

  Property            Configuration
  ------------------- -----------------------------------
  Signing algorithm   HS256
  Secret              `JWT_SECRET` environment variable
  Expiration          15 minutes
  Issuer              `Nexa`
  Audience            `Nexa-api`
  Subject (`sub`)     Internal Transcendence user ID

The issuer and audience values are the current configured values and
should be kept consistent between signing and verification.

## 7.2 Conceptual JWT structure

A JWT has three parts:

``` text
HEADER.PAYLOAD.SIGNATURE
```

Conceptual example (illustrative, not a real token):

``` json
{
  "iss": "Nexa",
  "aud": "Nexa-api",
  "sub": "9",
  "iat": 1795600000,
  "exp": 1795600900
}
```

The `sub` claim identifies the internal Transcendence user. It is not a
client-supplied user ID.

The backend verifies the token signature and its relevant claims. The
frontend must treat the token as an opaque HttpOnly cookie and must not
attempt to manage its value.

## 7.3 Access-token lifecycle

``` mermaid
flowchart TD
    A[Successful local login or 42 OAuth] --> B[Sign access JWT]
    B --> C[Set access_token cookie]
    C --> D[Frontend makes API request]
    D --> E[Backend verifies JWT]
    E --> F{Valid and not expired?}
    F -->|Yes| G[Request may continue]
    F -->|No| H[Return 401]
    H --> I[Frontend requests refresh]
    I --> J[New access JWT issued if refresh session is valid]
```

The access JWT is not stored in PostgreSQL. Its signature and claims are
verified by the backend.

------------------------------------------------------------------------

# 8. Refresh-token architecture

Refresh tokens allow a user to remain authenticated after the
short-lived access JWT expires.

Unlike access JWTs, refresh tokens are opaque random values. They are
not JWTs.

## 8.1 Generation and storage

Refresh tokens are generated using Node.js cryptographic randomness:

``` ts
randomBytes(32).toString('hex');
```

The raw token is delivered to the browser in an HttpOnly cookie.

Only a SHA-256 hash of the refresh token is stored in PostgreSQL. The
raw refresh token is not stored in the database.

Conceptually:

``` text
Raw refresh token
       |
       +----> HttpOnly cookie in browser
       |
       +----> SHA-256 hash ----> PostgreSQL
```

When the browser presents a refresh token, the backend hashes the
presented value and compares it with the stored hash.

## 8.2 Why hash refresh tokens?

If the database is exposed, an attacker should not be able to take a
stored refresh-token value and immediately use it as a bearer
credential.

The backend stores a hash instead of the raw token, reducing the impact
of database disclosure.

## 8.3 Refresh-token rotation

Every successful refresh rotates the refresh token.

``` mermaid
sequenceDiagram
    participant FE as Frontend
    participant API as Express API
    participant S as Refresh Service
    participant DB as PostgreSQL

    FE->>API: POST /api/v1/auth/refresh + refresh cookie
    API->>S: Presented refresh token
    S->>S: SHA-256 hash presented token
    S->>DB: Find matching stored hash
    DB-->>S: Refresh-token record
    S->>S: Validate expiry and revocation status
    S->>DB: Revoke old token
    S->>S: Generate replacement token
    S->>DB: Store replacement token hash
    S->>DB: Link old token to replacement
    S->>S: Sign new access JWT
    S-->>API: New access JWT and refresh token
    API-->>FE: Set replacement cookies
```

The rotation process:

1.  Read the presented refresh token.
2.  Hash it using SHA-256.
3.  Find the matching token record in PostgreSQL.
4.  Check whether it has expired.
5.  Check whether it has already been revoked.
6.  Revoke the old token.
7.  Generate a replacement refresh token.
8.  Store the replacement token hash.
9.  Link the old token to its replacement through `replaced_by_id`.
10. Sign a new access JWT.
11. Set the new authentication cookies.

The old refresh token must no longer be accepted after successful
rotation.

## 8.4 Token families

Each login session has its own `family_id`.

A token family represents the refresh-token chain belonging to one login
session or device.

``` mermaid
flowchart TD
    A[Login on Device A] --> F1[Family A]
    B[Login on Device B] --> F2[Family B]

    F1 --> A1[Refresh token A1]
    A1 --> A2[Replacement A2]
    A2 --> A3[Replacement A3]

    F2 --> B1[Refresh token B1]
    B1 --> B2[Replacement B2]
```

Each device/session can be managed independently. A replay event in one
family should not automatically revoke unrelated device sessions.

## 8.5 Replay detection

Refresh-token reuse is an important security signal.

Example:

1.  A browser receives refresh token `R1`.
2.  The browser refreshes successfully.
3.  `R1` is revoked and replaced by `R2`.
4.  Someone later attempts to use `R1` again.
5.  The backend recognizes that the token was already rotated.
6.  The backend revokes the active tokens belonging to the affected
    token family.

``` mermaid
flowchart TD
    A[Refresh request with R1] --> B{Is R1 valid and active?}
    B -->|Yes| C[Rotate R1 into R2]
    B -->|No, already rotated| D[Replay detected]
    D --> E[Revoke active tokens in R1 family]
    E --> F[Require authentication again]
```

This limits the usefulness of a stolen old refresh token.

**Scope:** The family is the affected session family. Other device
sessions are not affected by the documented design.

## 8.6 Absolute expiration

Refresh-token expiration is absolute, not sliding.

A replacement token inherits the original session's expiration date.
Refreshing the session does not extend its lifetime indefinitely.

For example, if a session expires after seven days, rotating its refresh
token does not create a fresh seven-day window.

## 8.7 Remember Me and refresh lifetime

  Remember Me     Session refresh-token lifetime
  ------------- --------------------------------
  Disabled                                7 days
  Enabled                                30 days

The refresh token's absolute expiry is maintained across rotations.

------------------------------------------------------------------------

# 9. Cookies and browser integration

The backend sends authentication tokens through cookies.

The cookie names are:

-   `access_token`
-   `refresh_token`

## 9.1 Cookie properties

  Property   Access cookie    Refresh cookie
  ---------- ---------------- ----------------------------------------
  Name       `access_token`   `refresh_token`
  HttpOnly   Yes              Yes
  Secure     In production    In production
  SameSite   `Lax`            `Lax`
  Path       `/`              `/api/v1/auth`
  Lifetime   15 minutes       7 or 30 days, depending on Remember Me

The refresh cookie is scoped to the authentication API path. It is not
intended to be exposed to unrelated application routes.

## 9.2 Why HttpOnly?

HttpOnly prevents frontend JavaScript from reading the cookie value
directly.

The browser automatically attaches eligible cookies to requests. The
frontend should not attempt to extract the JWT or refresh token from
`document.cookie`.

This reduces direct token exposure to scripts running in the browser. It
does not by itself eliminate XSS or CSRF risks; the application still
needs appropriate frontend security and CSRF protections.

## 9.3 Frontend Fetch integration

``` ts
const response = await fetch('/api/v1/auth/me', {
    method: 'GET',
    credentials: 'include'
});
```

## 9.4 Frontend Axios integration

``` ts
axios.defaults.withCredentials = true;
```

For cross-origin frontend/backend deployments, the CORS configuration
must allow the exact frontend origin and credentials. A wildcard origin
cannot be used with credentialed browser requests.

## 9.5 Cookie lifecycle

``` mermaid
flowchart TD
    A[Login or OAuth succeeds] --> B[Server sends Set-Cookie]
    B --> C[Browser stores HttpOnly cookies]
    C --> D[Browser attaches eligible cookies to API requests]
    D --> E[Backend authenticates request]
    E --> F{Access JWT expired?}
    F -->|No| G[Continue request]
    F -->|Yes| H[Call refresh endpoint]
    H --> I[Server rotates refresh token]
    I --> J[Browser stores replacement cookies]
```

The frontend should use `/api/v1/auth/me` to obtain the current user's
authentication profile. It should not rely on reading token values.

------------------------------------------------------------------------

# 10. Authentication middleware and protected routes

The `authenticate` middleware is the API boundary that verifies a user's
access JWT.

It is used by protected routes that require an authenticated
Transcendence user.

## 10.1 Middleware flow

``` mermaid
flowchart TD
    A[Incoming protected API request] --> B[Read access_token cookie]
    B --> C{Cookie exists?}
    C -->|No| D[401 Unauthorized]
    C -->|Yes| E[Verify JWT signature and claims]
    E --> F{JWT valid?}
    F -->|No| D
    F -->|Yes| G[Read subject user ID]
    G --> H[Attach ID to req.user]
    H --> I[Continue to controller]
```

The middleware:

-   Reads `access_token` from parsed cookies.
-   Rejects missing or malformed tokens.
-   Verifies the JWT using `verifyAccessToken`.
-   Checks that the token contains a subject.
-   Attaches the authenticated user ID to `req.user`.
-   Returns `401 Unauthorized` when authentication fails.

The middleware does not trust a user ID supplied by the client.

## 10.2 Request identity

After authentication, feature controllers should use the
server-established request identity, for example:

``` ts
const userId = req.user!.id;
```

They should not use a request-body field such as:

``` json
{
  "userId": "9"
}
```

as proof of identity.

A client can change request-body data. The authenticated identity must
come from the verified token.

## 10.3 Authentication versus feature authorization

For real-time features, authentication is only the first check.

Example: a user may be authenticated but must still be checked for
membership in a particular game room.

``` mermaid
flowchart TD
    A[WebSocket or HTTP request] --> B[Authenticate user]
    B --> C{Valid identity?}
    C -->|No| D[Reject connection/request]
    C -->|Yes| E[Load requested resource]
    E --> F[Check membership / ownership / permissions]
    F --> G{Allowed?}
    G -->|No| H[Reject operation]
    G -->|Yes| I[Perform feature operation]
```

The real-time module must apply its own authorization checks after
authenticating the user.

------------------------------------------------------------------------

# 11. Current authenticated user endpoint

**Endpoint:** `GET /api/v1/auth/me`

This endpoint returns the currently authenticated user's authentication
profile.

It requires the `authenticate` middleware.

## 11.1 Request flow

``` mermaid
flowchart TD
    A[GET /api/v1/auth/me] --> B[authenticate middleware]
    B --> C[Verify access JWT]
    C --> D[Extract user ID from JWT subject]
    D --> E[Attach ID to req.user]
    E --> F[Current-user service]
    F --> G[Query PostgreSQL by authenticated ID]
    G --> H{User exists and active?}
    H -->|No| I[401 Unauthorized]
    H -->|Yes| J[Return safe user profile]
```

The repository retrieves the user by the authenticated ID:

``` sql
SELECT
    id,
    username,
    email,
    display_name,
    global_role,
    created_at,
    is_active
FROM users
WHERE id = $1
LIMIT 1;
```

The service rejects missing or inactive accounts.

## 11.2 Example successful response

``` json
{
  "id": "4",
  "username": "test_user_02",
  "email": "test_user_02@example.com",
  "displayName": null,
  "globalRole": "USER",
  "createdAt": "2026-11-21T18:49:27.053Z"
}
```

The response does not include `password_hash` or refresh-token hashes.

## 11.3 Error responses

  Status   Meaning
  -------- --------------------------------------
  `401`    Missing or invalid access token
  `401`    User no longer exists or is inactive
  `500`    Unexpected database or server error

**Do not confuse this endpoint with `GET /api/v1/me`.** The latter
belongs to the BE-03.1 user profile module.

------------------------------------------------------------------------

# 12. Refresh, logout, and session behavior

## 12.1 Refresh endpoint

**Endpoint:** `POST /api/v1/auth/refresh`

The refresh endpoint uses the refresh cookie to validate and rotate the
current session.

A successful refresh:

-   Validates the presented refresh token.
-   Rejects expired, revoked, or invalid tokens.
-   Detects reuse of a previously rotated token.
-   Rotates the refresh token.
-   Issues a new access JWT.
-   Replaces the authentication cookies.

The frontend should call this endpoint when it needs to renew an expired
access session.

## 12.2 Logout endpoint

**Endpoint:** `POST /api/v1/auth/logout`

Logout revokes the current refresh-token session and clears the
authentication cookies.

Conceptually:

``` mermaid
flowchart TD
    A[Logout request] --> B[Read refresh cookie]
    B --> C[Identify current refresh session]
    C --> D[Revoke current session token]
    D --> E[Clear authentication cookies]
    E --> F[Session can no longer be refreshed]
```

Clearing browser cookies alone is not sufficient session revocation. The
backend must revoke the corresponding refresh-token record so a copied
token cannot continue to renew the session.

The access JWT is short-lived and stateless. Clearing cookies prevents
the browser from sending it, while its signature remains valid until
expiration unless an additional access-token revocation mechanism is
implemented.

------------------------------------------------------------------------

# 13. Error handling contract

The authentication API should return appropriate HTTP status codes and
safe error messages.

  -----------------------------------------------------------------------
  Status                  Meaning                 Typical situation
  ----------------------- ----------------------- -----------------------
  `400`                   Bad Request             Invalid request body or
                                                  malformed input

  `401`                   Unauthorized            Invalid credentials,
                                                  missing/invalid access
                                                  token, invalid refresh
                                                  session

  `403`                   Forbidden               Authenticated identity
                                                  lacks permission, where
                                                  applicable

  `409`                   Conflict                Duplicate username or
                                                  email during
                                                  registration

  `500`                   Internal Server Error   Unexpected
                                                  server/database failure
  -----------------------------------------------------------------------

Authentication errors should not expose:

-   Password hashes.
-   Raw refresh tokens.
-   JWT signing secrets.
-   OAuth client secrets.
-   Provider access tokens.
-   SQL statements or database internals.

Log enough information for debugging, but never log credentials or
bearer tokens.

------------------------------------------------------------------------

# 14. Integration guide for other backend modules

This section is particularly important for teammates implementing
real-time features.

## 14.1 What the authentication module guarantees

When a protected HTTP request successfully passes `authenticate`:

-   The access JWT signature and claims have been verified.
-   The request has an authenticated Transcendence user ID in
    `req.user`.
-   The user ID came from the verified JWT subject, not from
    client-supplied request data.

The middleware does not automatically prove that the user belongs to a
game, tournament, chat, or workspace.

## 14.2 What a feature module should do

A real-time or application feature should:

1.  Authenticate the connection/request using the established
    access-token mechanism.
2.  Extract the authenticated user ID.
3.  Load the requested feature resource.
4.  Check whether the user is allowed to access it.
5.  Perform the operation only after authorization succeeds.

## 14.3 Example: game-room authorization

``` mermaid
sequenceDiagram
    participant C as Client
    participant A as Authentication Layer
    participant G as Game Feature
    participant DB as PostgreSQL

    C->>A: Request to join game room
    A->>A: Verify access JWT
    A-->>G: Authenticated user ID
    G->>DB: Load game and participants
    DB-->>G: Game membership data
    G->>G: Check user is a participant or allowed spectator
    alt User is authorized
        G-->>C: Join permitted
    else User is not authorized
        G-->>C: Reject access
    end
```

The game module owns the game-membership rule. Authentication only
supplies the trusted identity.

## 14.4 WebSocket / real-time integration considerations

The current HTTP authentication middleware establishes the pattern for
verifying the access JWT. A WebSocket handshake is not automatically
protected merely because HTTP routes use `authenticate`.

The real-time module must explicitly integrate JWT verification into its
connection-handshake flow, using the same verification service and the
project's cookie-based credential model.

Important considerations:

-   Browsers can send eligible cookies during a WebSocket handshake,
    subject to cookie scope and browser rules.
-   The server must read and verify the `access_token` cookie during the
    handshake.
-   The authenticated user ID should be attached to the server-side
    socket context.
-   Do not trust a user ID sent in a WebSocket message as the sender's
    identity.
-   Validate authorization for each room, game, or channel.
-   Handle expired access tokens and reconnection through the existing
    refresh flow.
-   Do not expose refresh tokens in WebSocket messages.
-   Review origin validation and cross-site WebSocket protections as
    part of the real-time implementation.

**Important boundary:** The HTTP `authenticate` middleware does not by
itself implement WebSocket authentication. The real-time module must
call the shared JWT verification logic or a dedicated adapter around it.

------------------------------------------------------------------------

# 15. Security design decisions

  Security concern                 Current design
  -------------------------------- ----------------------------------------
  Local password storage           Argon2id hashes
  Plaintext passwords              Never stored
  JWT signing                      HS256 using `JWT_SECRET`
  Access-token lifetime            15 minutes
  Refresh-token generation         Cryptographically random 32-byte value
  Refresh-token database storage   SHA-256 hash only
  Refresh-token rotation           New token replaces old token
  Refresh-token replay             Detect reused rotated token
  Session isolation                Separate token families
  Session expiration               Absolute expiration
  Cookie access from JS            Prevented with HttpOnly
  OAuth callback protection        Random state stored in Express session
  User identity                    Derived from verified JWT subject
  New registration role            Explicit `USER`

## 15.1 Environment secrets

The following values must be supplied through environment configuration
and must not be committed to source control:

-   `JWT_SECRET`
-   42 OAuth client ID
-   42 OAuth client secret
-   Express session secret
-   Database credentials

Do not put real values in documentation, logs, commits, or example
configuration files.

## 15.2 CSRF and cookie security

HttpOnly protects cookies from direct JavaScript reads, but it is not a
CSRF defense.

Because the browser automatically attaches cookies, cookie-authenticated
state-changing endpoints need a deliberate CSRF protection strategy.

The original implementation notes identify a CSRF protection review as
remaining work. Do not assume that `SameSite=Lax` alone is a complete
CSRF solution for every deployment topology.

The frontend/backend deployment, CORS policy, cookie domain, SameSite
setting, and CSRF strategy must be reviewed together.

## 15.3 Rate limiting

Login rate limiting and brute-force protection are identified as
remaining security work in the original BE-02 notes. Until implemented
and verified, do not claim that the login endpoint has comprehensive
brute-force protection.

------------------------------------------------------------------------

# 16. Testing and verification

The original authentication implementation notes record testing in these
areas.

## 16.1 Registration tests

-   Valid registration.
-   Invalid username.
-   Invalid email.
-   Invalid password.
-   Duplicate username/email.
-   Argon2id hash stored in PostgreSQL.
-   Successful registration creates an authenticated session.

## 16.2 Login tests

-   Login using username.
-   Login using email.
-   Incorrect password.
-   Nonexistent username.
-   OAuth-only account without a password.
-   Remember Me enabled and disabled.

Invalid credentials consistently return `401 Unauthorized`.

## 16.3 Refresh-token tests

-   Successful token rotation.
-   Concurrent refresh requests.
-   Refresh-token replay detection.
-   Revocation of the affected token family.
-   Expired token rejection.
-   HTTP replay test.

## 16.4 Current-user endpoint tests

  Test                            Expected   Recorded result
  ----------------------------- ---------- -----------------
  Valid access-token cookie            200               200
  Missing access-token cookie          401               401
  Invalid access-token cookie          401               401

## 16.5 TypeScript verification

The backend type-check command is:

``` bash
npm run check
```

The original authentication notes record that the TypeScript check
passed.

**Testing note:** These are the test areas and results recorded in the
supplied BE-02 documentation. A teammate should run the current test
suite against the current branch before treating this document as proof
that every test still passes after later changes.

------------------------------------------------------------------------

# 17. Implementation status

The following status is based on the supplied authentication
documentation and the project decisions confirmed during development.

## Implemented

-   [x] Local account registration
-   [x] Argon2id password hashing
-   [x] Explicit `USER` role on self-registration
-   [x] Local login using username or email
-   [x] Rejection of passwordless accounts through local login
-   [x] 42 OAuth start and callback flow
-   [x] OAuth state storage and validation
-   [x] Creation/resolution of 42 OAuth application accounts
-   [x] JWT access-token signing and verification
-   [x] Authentication middleware
-   [x] Refresh-token persistence
-   [x] Refresh-token rotation
-   [x] Refresh-token replay detection
-   [x] Token-family isolation
-   [x] Absolute refresh-token expiration
-   [x] Remember Me lifetime selection
-   [x] Logout and refresh-session revocation
-   [x] Current authenticated-user endpoint
-   [x] API versioning under `/api/v1`
-   [x] HttpOnly authentication cookies

## Remaining or requiring further verification

-   [ ] Login rate limiting and brute-force protection
-   [ ] Complete CSRF protection review and implementation
-   [ ] Express session regeneration after successful OAuth
    authentication
-   [ ] More comprehensive automated integration tests
-   [ ] Frontend refresh coordination and concurrent refresh handling
-   [ ] WebSocket handshake authentication integration by the real-time
    feature module
-   [ ] Production OAuth callback and cookie/CORS configuration
    verification

## Deliberately excluded from the agreed project scope

-   [ ] Account linking
-   [ ] Two-factor authentication (2FA)

Email verification appeared as a separate item in the original notes,
but it is not part of the implemented BE-02 behavior documented here.
Its future scope should be decided separately rather than assumed to
exist.

------------------------------------------------------------------------

# 18. Source code map

The supplied BE-02 source structure:

``` text
src/modules/auth/
├── controllers/
│   └── auth.controller.ts
│
├── routes/
│   └── auth.routes.ts
│
├── repositories/
│   ├── oauth.repository.ts
│   ├── refresh-token.repository.ts
│   └── user.repository.ts
│
├── services/
│   ├── 42-oauth.service.ts
│   ├── jwt.service.ts
│   ├── refresh-token.service.ts
│   ├── password.service.ts
│   ├── registration.service.ts
│   ├── registration.validation.ts
│   ├── login.service.ts
│   ├── login.validation.ts
│   └── current-user.service.ts
│
├── middlewares/
│   └── authenticate.ts
│
└── types/
    └── express.d.ts
```

The exact repository may contain additional OAuth configuration,
database configuration, cookie helpers, validation middleware, and
application setup files.

## 18.1 Where to look when changing something

  Concern                               Main place to inspect
  ------------------------------------- --------------------------------------------
  Route definitions                     `routes/auth.routes.ts`
  HTTP request/response handling        `controllers/auth.controller.ts`
  Local password hashing/verification   `services/password.service.ts`
  Local registration logic              `services/registration.service.ts`
  Login logic                           `services/login.service.ts`
  42 OAuth flow                         `services/42-oauth.service.ts`
  JWT creation and verification         `services/jwt.service.ts`
  Refresh-token lifecycle               `services/refresh-token.service.ts`
  Refresh-token SQL                     `repositories/refresh-token.repository.ts`
  OAuth identity SQL                    `repositories/oauth.repository.ts`
  User SQL used by authentication       `repositories/user.repository.ts`
  Protected-route authentication        `middlewares/authenticate.ts`
  Express request user typing           `types/express.d.ts`

------------------------------------------------------------------------

# 19. Important integration contract for the real-time backend teammate

The authentication module's most important output for another backend
module is the **trusted Transcendence user ID**.

A real-time feature should not need to understand:

-   How the user registered.
-   Whether the user used 42 OAuth or local login.
-   How Argon2id works.
-   How refresh tokens rotate.
-   How OAuth authorization codes are exchanged.

Those are authentication responsibilities.

A real-time feature does need to understand:

1.  How to verify an incoming connection's access JWT using the shared
    verification implementation.
2.  How to obtain the authenticated user ID from the verified identity.
3.  How to attach that identity to its socket/connection context.
4.  How to authorize access to its own resources.
5.  How to handle expired access tokens and reconnects.

## Responsibility split

  -----------------------------------------------------------------------
  Authentication module (BE-02)       Real-time feature module
  ----------------------------------- -----------------------------------
  Establish user identity             Consume verified identity

  Verify access JWT                   Authenticate WebSocket handshake
                                      using JWT verification

  Issue and rotate refresh tokens     Handle reconnect after session
                                      renewal

  Maintain refresh sessions           Authorize game/chat/room membership

  Provide authenticated user ID       Enforce feature-specific
                                      permissions

  Reject invalid credentials          Reject unauthorized feature
                                      operations
  -----------------------------------------------------------------------

**The key integration principle:** Authenticate once at the connection
boundary, keep the identity server-side, and still authorize every
resource-specific operation. Never accept a client-provided user ID as
proof of identity.

------------------------------------------------------------------------

# 20. Final summary

BE-02 provides the identity and session foundation for Transcendence.

It supports local email/username-and-password authentication and 42
OAuth authentication. Both methods establish an application session
using a short-lived access JWT and a rotating opaque refresh token.

Local passwords are hashed with Argon2id. OAuth-only accounts have no
local password. Refresh tokens are stored as SHA-256 hashes, rotated
after use, grouped into session families, and protected by replay
detection. Authentication cookies are HttpOnly, and protected API
requests use the shared JWT verification middleware.

For the real-time backend, the main integration point is the verified
Transcendence user identity. The real-time module must reuse the JWT
verification logic for its connection handshake and then implement its
own game, chat, room, or tournament authorization rules.

**BE-02 is the authentication foundation. It establishes who the user
is; feature modules decide what that authenticated user is allowed to
do.**
