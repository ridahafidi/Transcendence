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
| `conversations`, `conversation_participants`, `messages` | Each conversation belongs to a friendship or workspace. Participants use the composite key `(conversation_id, user_id)`. Messages reference a conversation and sender and store `content TEXT`. |
| `files` | `owner_id` references a user and `workspace_id` is optional. Metadata includes `storage_path TEXT`, `size_bytes BIGINT` and visibility. |
| `notifications` | Each recipient has entries with `type VARCHAR(100)`, `message TEXT` and `is_read BOOLEAN`. |
| `api_keys` | Each key belongs to a user and stores a unique `key_hash VARCHAR(255)`, `rate_limit_per_min INTEGER` and revocation time. |
| `rag.source`, `rag.chunks` | Workspace documents use `doc_id TEXT` as the primary key. Chunks reference the source and workspace, use `(doc_id, chunk_index)` as their key and store `embedding vector`. |
| `schema_migrations` | A unique `name VARCHAR(255)` and `applied_at` record each applied migration. |

## Features List

| Feature | Functionality | Contributors |
| --- | --- | --- |
| Accounts and profiles | Register, sign in locally or with 42, edit settings, manage avatars and view profiles. | rhafidi, yel-ouam, hajadid |
| Friends and presence | Send and manage requests, remove friends and see who is online. | rhafidi, aezghari, yel-ouam, hajadid |
| Workspaces and permissions | Create, edit and delete workspaces, manage members and roles, and transfer ownership through the API. | aezghari, yel-ouam, hajadid |
| Kanban | Assign tasks, set deadlines and priorities, and move tasks between To Do, In Progress and Done. | aezghari, yel-ouam, hajadid |
| Chat and collaboration | Exchange direct messages and collaborate in live workspace channels with message history. | aezghari, yel-ouam, hajadid |
| Notifications | Receive friendship, message, membership and assignment alerts. Manage unread counts and delete entries. | aezghari, rhafidi, yel-ouam, hajadid |
| Files | Upload, preview, download and delete private or shared workspace files. | rhafidi, yel-ouam, hajadid |
| Administration | Inspect, create, edit and deactivate accounts. The API also supports reactivation. | rhafidi, yel-ouam, hajadid |
| Developer access | Issue and revoke keys and use the public API to access workspaces and manage tasks. | rhafidi, aezghari, yel-ouam, hajadid |
| Analytics | View team activity, completed tasks and task status in dashboard charts. Select a date range or export workspace statistics as CSV through the dashboard API. | aezghari, hajadid, iboubkri |
| AI assistant | Ask about workspace content and create workspaces and tasks through chat. | iboubkri, aezghari |
| Interface | Navigate public pages, account screens, the workspace layout and the component gallery. | hajadid, yel-ouam, iboubkri |

## Modules

| Module | Type | Points | Purpose and implementation | Contributors |
| --- | --- | ---: | --- | --- |
| Web · Frontend and backend frameworks | Major | 2 | React builds reusable views and Express organizes the REST API. | hajadid, yel-ouam, aezghari, rhafidi |
| Web · Real-time features | Major | 2 | Socket.IO updates presence and delivers messages and alerts immediately. | aezghari, yel-ouam |
| Web · User interaction | Major | 2 | Profiles, friendships and direct chat help users find and contact teammates. | rhafidi, aezghari, yel-ouam, hajadid |
| Web · Public API | Major | 2 | Seven documented operations support external integrations with hashed API keys and per-key rate limits. | rhafidi, aezghari, yel-ouam, hajadid |
| Web · Notifications | Minor | 1 | A persistent inbox with live alerts keeps users informed about relevant changes. | aezghari, rhafidi, yel-ouam, hajadid |
| Web · Real-time collaboration | Minor | 1 | Shared workspace chat lets members coordinate tasks in real time. | aezghari, yel-ouam, hajadid |
| Web · Custom design system | Minor | 1 | A shared palette, typography, icons and 13 reusable controls keep screens consistent. | hajadid |
| Web · File management | Minor | 1 | Upload validation, progress indicators, previews and permission checks support file sharing. | rhafidi, yel-ouam, hajadid |
| User Management · Standard user management and authentication | Major | 2 | Accounts, editable profiles, avatars and friend status give users a persistent identity. | rhafidi, aezghari, yel-ouam, hajadid |
| User Management · OAuth 2.0 | Minor | 1 | The 42 authorization flow lets students use their existing accounts. | rhafidi, yel-ouam, hajadid |
| User Management · Advanced permissions | Major | 2 | Admin checks and workspace roles restrict views and actions according to responsibility. | rhafidi, aezghari, yel-ouam, hajadid |
| User Management · Organization system | Major | 2 | Workspaces group members, roles and tasks so each team manages its own work. | aezghari, yel-ouam, hajadid |
| Artificial Intelligence · Retrieval-Augmented Generation (RAG) | Major | 2 | pgvector retrieves relevant workspace and task passages to ground Gemini's answers. | iboubkri |
| Artificial Intelligence · LLM interface | Major | 2 | A chat interface connects Gemini to application tools so users can create tasks and workspaces by prompt. | iboubkri |

**Module calculation** (before evaluation)

9 Major × 2 points + 5 Minor × 1 point = **23 points**. Evaluation determines which modules earn credit, up to 14 required points and 5 bonus points.

## Individual Contributions

- **iboubkri** built the Docker and Nginx deployment and integrated Gemini, retrieval and tool calls. To keep answers current, a worker reindexes documents when workspace or task data changes.
- **yel-ouam** coordinated delivery and connected the React screens to REST and Socket.IO. A shared refresh request prevents concurrent authentication failures from triggering duplicate session renewals.
- **aezghari** designed the workspace, task, chat, presence, notification and analytics services. Task version checks prevent one member's stale edits from overwriting another member's changes.
- **rhafidi** implemented authentication, profiles, friendships, administration, API keys and file storage. File content checks and membership checks protect shared uploads.
- **hajadid** designed the application layout, forms, dashboard charts and component gallery. Reusable controls and responsive layouts keep the interface consistent across screen sizes.
