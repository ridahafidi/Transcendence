*This project has been created as part of the 42 curriculum by iboubkri, yel-ouam, aezghari, rhafidi, hajadid.*

# Nexa — transcendence

## Description

Nexa is a collaborative workspace application built at 1337. It helps teams organize tasks, share files and discuss work in one place. Members can track progress on a Kanban board, chat in real time and receive notifications. An AI assistant answers questions about workspace data and creates workspaces and tasks from natural-language requests.

## Instructions

You need Git, GNU Make, OpenSSL, Docker Engine with the Compose v2 plugin and a browser. Run the commands in Linux or WSL with Docker running and ports 80 and 443 available. Docker provides Node.js 26, Python 3.12 and PostgreSQL 19 with pgvector. You also need a 42 OAuth application and a Gemini API key.

**1. Clone the project and prepare the environment.**

```sh
git clone --branch dev https://github.com/ridahafidi/Transcendence.git nexa
cd nexa
umask 077
cp .env.example .env
mkdir -p secrets
```

**2. Generate the JWT signing keys for the new installation.**

```sh
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out secrets/jwt-private.pem
openssl pkey -in secrets/jwt-private.pem -pubout -out secrets/jwt-public.pem
```

**3. Configure `.env`.** Keep the database host, port, internal service URLs, storage paths and JWT paths from [.env.example](.env.example). Set these local URLs and register the same callback in your 42 application.

```dotenv
APP_URL=https://localhost
FRONTEND_URL=https://localhost
FORTYTWO_REDIRECT_URI=https://localhost/api/v1/auth/42/callback
```

- Choose values for `POSTGRES_DB`, `POSTGRES_USER` and `POSTGRES_PASSWORD`.
- Generate `SESSION_SECRET` with `openssl rand -hex 32` and paste the output into `.env`.
- Fill in `FORTYTWO_CLIENT_ID` and `FORTYTWO_CLIENT_SECRET` from your 42 application.
- Keep one `GEMINI_API_KEY` entry. Add `GENERATION_MODEL` for a Gemini model supporting Interactions and function calling, `EMBEDDING_MODEL` for the embedding model and `EMBED_DIM` for its output dimension as an integer.

**4. Build and start Nexa.**

```sh
make up
```

Docker builds the frontend and starts the services. The backend applies database migrations automatically. Open [https://localhost](https://localhost), verify the local self-signed certificate and register or sign in with 42. Use `docker compose stop` to stop the containers and `docker compose start` to resume them.

## Resources

- [React](https://react.dev/learn), [Express routing](https://expressjs.com/en/guide/routing.html) and [Socket.IO rooms](https://socket.io/docs/v4/rooms/)
- [PostgreSQL constraints](https://www.postgresql.org/docs/current/ddl-constraints.html), [pgvector](https://github.com/pgvector/pgvector) and [Docker Compose secrets](https://docs.docker.com/compose/how-tos/use-secrets/)
- [FastAPI](https://fastapi.tiangolo.com/tutorial/), [Gemini embeddings](https://ai.google.dev/gemini-api/docs/embeddings) and [function calling](https://ai.google.dev/gemini-api/docs/function-calling)
- Nexa's [public API specification](srcs/backend/src/docs/openapi.json) and [real-time event documentation](srcs/backend/src/realtime/realtimeDOC.md)

**AI usage.** Codex helped prepare this README by reviewing the source code, Git history and setup commands. Within Nexa, Gemini generates answers from retrieved workspace information and calls tools to list workspaces, create workspaces and create tasks.

## Team Information

| Login | Role | Responsibilities |
| --- | --- | --- |
| iboubkri | Product Owner | Product direction, infrastructure, deployment and AI |
| yel-ouam | Project Manager | Team coordination and frontend integration with backend APIs |
| aezghari | Technical Lead / Architect | Architecture, workspace services, real-time communication and analytics |
| rhafidi | Developer | Authentication, accounts, friendships, administration, public API and files |
| hajadid | Developer | Visual design, user experience, layouts and frontend components |

## Project Management

The team assigned Jira tasks by feature and technical responsibility. Members used Discord for coordination and met to discuss changes and blockers. The team followed Git Flow with feature branches, GitHub pull requests, `dev` for integration and `main` for stable work.

## Technical Stack

| Area | Technologies and purpose |
| --- | --- |
| Frontend | React, TypeScript and React Router organize screens into reusable components. Vite builds the client. Tailwind CSS and Lucide provide consistent styling and icons. |
| Backend | Express handles REST routes and permission checks. Axios connects the frontend to the API. Shared Zod schemas validate request data. |
| Database | PostgreSQL enforces relationships and supports transactions for related updates. pgvector keeps semantic search and workspace membership checks in the same database. |
| Real-time communication | Socket.IO rooms deliver messages, presence updates and notifications to the relevant users. |
| Authentication | Argon2id protects passwords. RS256 JWTs and rotating refresh tokens maintain sessions. OAuth 2.0 supports 42 sign-in. |
| AI | FastAPI runs the Gemini assistant and a background worker indexes workspace and task content. |
| Deployment | Docker Compose starts the services together. Nginx serves the frontend and proxies HTTPS and Socket.IO traffic. |

## Database Schema

Most tables use an `id BIGINT` primary key. Foreign keys reference those IDs unless indicated otherwise. Dates and times use `TIMESTAMPTZ`.

| Tables | Key fields and relationships |
| --- | --- |
| `users` | Unique `email VARCHAR(255)` and `username VARCHAR(100)`, `password_hash VARCHAR(255)`, `global_role VARCHAR(50)` and `is_active BOOLEAN`. An optional `avatar_file_id` references `files`. |
| `oauth_accounts`, `refresh_tokens` | Both reference users through `user_id`. Provider identities are unique per provider. Refresh tokens store a unique `token_hash CHAR(64)`, `family_id UUID` and expiry. |
| `friendships` | `requester_id` and `adresse_id` reference two different users. Each pair is unique and has a pending or accepted `status VARCHAR(50)`. |
| `workspaces`, `workspace_members` | Each workspace has a `name VARCHAR(150)` and creator. A unique `(workspace_id, user_id)` pair links members to workspaces with an owner, moderator or member role. |
| `tasks` | Each task references a workspace, creator and optional assignee. Fields include `title VARCHAR(200)`, status, priority, due date and `version INTEGER` for concurrent edits. |
| `conversations`, `messages` | Each conversation has a `type VARCHAR(50)` (`DIRECT` linked uniquely to `friendship_id`, or `WORKSPACE_CHANNEL` linked uniquely to `workspace_id`). Messages reference a conversation and `sender_id` and store `content TEXT`. |
| `files` | `owner_id` references a user and `workspace_id` is optional. Metadata includes `storage_path TEXT`, `size_bytes BIGINT` and visibility. |
| `notifications` | Each recipient has entries with `type VARCHAR(100)`, `message TEXT` and `is_read BOOLEAN`. |
| `api_keys` | Each key belongs to a user and stores a unique `key_hash VARCHAR(255)`, `rate_limit_per_min INTEGER` and revocation time. |
| `rag.source`, `rag.chunks` | Workspace documents use `doc_id TEXT` as the primary key. Chunks reference the source and workspace, use `(doc_id, chunk_index)` as their key and store `embedding vector`. |
| `schema_migrations` | A unique `name VARCHAR(255)` and `applied_at` record each applied migration. |

## Features List

| Feature | Functionality | Contributors |
| --- | --- | --- |
| Accounts and profiles | Register, sign in locally or with 42, edit settings, upload/delete avatars, view profiles and other users' avatars. | rhafidi, yel-ouam, hajadid |
| Friends and presence | Send and manage requests, remove friends and see real-time online status. | rhafidi, aezghari, yel-ouam, hajadid |
| Workspaces and permissions | Create, edit and delete workspaces; search, filter, sort and paginate workspaces; manage members, roles and ownership transfers with live role updates. | aezghari, yel-ouam, hajadid |
| Kanban | Assign tasks, set deadlines and priorities, move tasks between To Do, In Progress and Done with optimistic locking (`version`). | aezghari, yel-ouam, hajadid |
| Chat and collaboration | Exchange direct messages and collaborate in live workspace channels with paginated message history. | aezghari, yel-ouam, hajadid |
| Notifications | Receive real-time friendship, direct message, membership, role change and task assignment alerts; manage unread counts and delete entries. | aezghari, rhafidi, yel-ouam, hajadid |
| Files | Upload, inline preview (images/PDF), download and delete private or shared workspace files with magic-byte content validation and progress indicators. | rhafidi, yel-ouam, hajadid |
| Administration | Inspect, create, edit, deactivate and reactivate user accounts with role and status filtering. | rhafidi, yel-ouam, hajadid |
| Developer access | Issue and revoke API keys and test all 7 public API endpoints with live rate-limit headers and Swagger/OpenAPI docs. | rhafidi, aezghari, yel-ouam, hajadid |
| Analytics dashboard | View real-time workspace metrics and interactive charts (tasks created, messages sent, tasks by status), filter by workspace and custom UTC date range, and export CSV or printable PDF reports. | aezghari, yel-ouam, hajadid |
| AI assistant (RAG & LLM) | Ask natural-language questions grounded in indexed workspace and task data via `pgvector`, and list or create workspaces and tasks through the real-time Socket.IO chat assistant interface. | iboubkri, aezghari |
| Interface and browser support | Navigate public pages, Privacy Policy and Terms of Service, responsive mobile/desktop layouts and the component gallery (`/design`) with consistent behavior across Chrome, Firefox and Brave. | hajadid, yel-ouam, iboubkri |

## Modules

| Module | Type | Points | Justification and implementation | Contributors |
| --- | --- | ---: | --- | --- |
| Web · Frontend and backend frameworks | Major | 2 | React + TypeScript + React Router organize reusable views and Express structures the REST API with shared `@repo/contracts` Zod schemas. | hajadid, yel-ouam, aezghari, rhafidi |
| Web · Real-time features using WebSockets | Major | 2 | Socket.IO over WSS delivers live workspace/direct chat, online presence, notifications, role changes and dashboard invalidations with automatic JWT refresh on reconnect. | aezghari, yel-ouam |
| Web · User interaction | Major | 2 | Profiles (`/users/:username`), a full friendships workflow (request/accept/reject/cancel/remove) and real-time direct messaging let users connect and communicate. | rhafidi, aezghari, yel-ouam, hajadid |
| Web · Public API | Major | 2 | Seven documented `/api/public/v1/*` endpoints (`GET`, `POST`, `PUT`, `DELETE`) enable external integrations with hashed `X-API-Key` auth, per-key rate limiting and Swagger/OpenAPI docs. | rhafidi, aezghari, yel-ouam, hajadid |
| Web · Complete notification system | Minor | 1 | A persistent PostgreSQL inbox with live Socket.IO sync (`notification:new`, `read`, `read_all`, `deleted`) and unread counters keeps users informed across tabs. | aezghari, rhafidi, yel-ouam, hajadid |
| Web · Custom-made design system | Minor | 1 | A shared Tailwind color palette, typography, Lucide icon set, 13+ reusable UI components (`src/components/`) and `/design` showcase keep the UI consistent. | hajadid, yel-ouam |
| Web · File upload and management system | Minor | 1 | Supports 9 file types up to 10 MB with client + 2-stage server magic-byte validation, private/workspace access control, upload progress bars, inline image/PDF previews, downloads and deletion. | rhafidi, yel-ouam, hajadid |
| Web · Advanced search with filters, sorting and pagination | Minor | 1 | Workspaces support search, task-count filters (`all`, `with_tasks`, `without_tasks`), sorting (`recent`, `name`, `tasks`) and pagination; Admin supports user search, role/status filtering and pagination. | aezghari, yel-ouam, hajadid |
| Accessibility and Internationalization. Support for additional browsers | Minor | 1 | Tested and verified across Google Chrome, Mozilla Firefox and Brave with consistent UI/UX, full REST/WSS real-time support, zero console errors under strict CSP and documented browser-specific notes below. | yel-ouam, hajadid, iboubkri |
| User Management · Standard user management and authentication | Major | 2 | Editable profiles, uploaded avatars with initials/badge fallback (self and other users), friends with live online status and public profile pages provide complete identity management. | rhafidi, aezghari, yel-ouam, hajadid |
| User Management · Remote authentication with OAuth 2.0 | Minor | 1 | The 42 Intra OAuth 2.0 flow lets users sign in with their 42 accounts alongside standard email/password authentication. | rhafidi, yel-ouam, hajadid |
| User Management · Advanced permissions system | Major | 2 | Global roles (`ADMIN`, `USER`) gate full user CRUD + deactivate/reactivate, while workspace roles (`OWNER`, `MODERATOR`, `MEMBER`) enforce action-level and UI-level access control. | rhafidi, aezghari, yel-ouam, hajadid |
| User Management · Organization system | Major | 2 | Workspaces act as organizations supporting create/edit/delete, adding/removing members, role updates, atomic ownership transfer and scoped tasks, chat and files. | aezghari, yel-ouam, hajadid |
| Data and Analytics · Advanced analytics dashboard | Major | 2 | Interactive bar, line and doughnut charts visualize tasks created, workspace messages and task statuses with real-time `dashboard:invalidate` updates, workspace/date-range filters and CSV + print/PDF export. | aezghari, yel-ouam, hajadid |
| Artificial Intelligence · Retrieval-Augmented Generation (RAG) | Major | 2 | PostgreSQL `pgvector` and a background indexing worker retrieve relevant workspace and task passages to ground Gemini answers in live team data. | iboubkri, aezghari |
| Artificial Intelligence · Complete LLM system interface | Major | 2 | A Socket.IO-connected chat interface integrates Gemini Interactions with function-calling tools so users can query workspace context and create workspaces or tasks via natural-language prompts with error and connection-state handling. | iboubkri, aezghari |

**Module calculation** (before evaluation)

10 Major × 2 points + 6 Minor × 1 point = **26 points** (14 mandatory points required + up to 5 bonus points counted = 19 points maximum).

### Browser Support and Known Limitations

Nexa is tested and compatible with the latest stable versions of **Google Chrome** (mandatory baseline), **Mozilla Firefox** and **Brave**, covering authentication, Socket.IO over WSS, file uploads/previews, analytics charts and responsive layouts with consistent UI/UX:

- **Local self-signed HTTPS/WSS certificate:** On `https://localhost`, Firefox and Brave require accepting the self-signed certificate security prompt once before WebSocket (`wss://`) connections are established.
- **Brave Shields:** First-party cookies for `localhost` must remain allowed so `HttpOnly` refresh-token cookies persist across page reloads.
- **Firefox PDF export:** Dashboard PDF export uses the browser's native print dialog (`window.print()`); enabling *Print backgrounds* in Firefox preserves chart and status badge colors.
- **Strict Content Security Policy:** Zod runs in `jitless` mode so schema validation works without `unsafe-eval` warnings or errors across Chrome, Firefox and Brave.

## Individual Contributions

- **iboubkri** built the Docker and Nginx deployment and integrated Gemini, retrieval and tool calls. To keep answers current, a worker reindexes documents when workspace or task data changes.
- **yel-ouam** coordinated delivery and connected the React screens to REST and Socket.IO. A shared refresh request prevents concurrent authentication failures from triggering duplicate session renewals.
- **aezghari** designed the workspace, task, chat, presence, notification and analytics services. Task version checks prevent one member's stale edits from overwriting another member's changes.
- **rhafidi** implemented authentication, profiles, friendships, administration, API keys and file storage. File content checks and membership checks protect shared uploads.
- **hajadid** designed the application layout, forms, dashboard charts and component gallery. Reusable controls and responsive layouts keep the interface consistent across screen sizes.
