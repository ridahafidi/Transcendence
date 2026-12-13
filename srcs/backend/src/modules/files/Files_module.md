# Files Module Documentation

## Overview

The Files module supports general private/workspace files as well as the existing avatar API. General files are stored locally and their metadata is stored in PostgreSQL. All endpoints require authentication.

The existing avatar endpoints and their 5 MB PNG/JPEG restrictions remain unchanged.

## General file API

Base path: `/api/v1/files`

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/files` | List accessible files, optionally filtered by scope |
| POST | `/api/v1/files` | Upload a private or workspace file |
| GET | `/api/v1/files/:fileId` | Download a file; optionally preview a supported image or PDF |
| DELETE | `/api/v1/files/:fileId` | Delete an authorized file |

### List files

`GET /api/v1/files?scope=all&page=1&limit=50`

Scopes:

- `all` (default): the caller's private files and files in workspaces they belong to.
- `mine`: the caller's private files.
- `workspace`: files in all workspaces the caller belongs to.

`workspaceId` may be added with `scope=workspace` to filter to one workspace. Page size is capped at 100. The response is `{ data: { files, total, page, limit } }`. File records expose `id`, `ownerId`, `workspaceId`, `name`, `mimeType`, `sizeBytes`, `visibility`, and `createdAt`; storage filenames and paths are not exposed.

### Upload

`POST /api/v1/files` uses `multipart/form-data`:

- Required: `file` (one non-empty file, any extension/type).
- Optional: `workspaceId` to share it with a workspace; omit it for a private file.
- Maximum size: 10 MiB.

The upload response is `201 Created` with `{ data: file }`. Workspace uploads require the authenticated user to be a member. File names are retained as metadata while physical files use generated UUID names.

### Download and preview

`GET /api/v1/files/:fileId` returns a download with `Content-Disposition: attachment`. Add `?inline=true` to preview only signature-checked PNG, JPEG, GIF, WebP, or PDF content. Other formats, including ZIP and RAR, are always downloads. `X-Content-Type-Options: nosniff` and private, no-store caching are set. Only the owner can retrieve a private file; workspace files are available to workspace members.

### Delete

`DELETE /api/v1/files/:fileId` returns `204 No Content`. Private files can be deleted by their owner. Workspace files can be deleted by their uploader or a workspace owner/moderator. Avatar records are excluded from general file listing, download, and deletion.

## Storage and metadata

`AVATAR_STORAGE_PATH` configures avatar storage (currently `./backend/uploads/avatars` in the backend environment), and `FILE_STORAGE_PATH` configures general files (`./backend/uploads/files`). Stored filenames are UUIDs with a safe lowercase alphanumeric extension (or `.bin` when needed). The existing `files` table already provides `owner_id`, `workspace_id`, and `visibility`; no migration is required. Avatar records remain linked through `users.avatar_file_id`.

General file uploads accept arbitrary data and do not claim to scan or verify archive/document contents. Only the limited set of preview types above is signature checked before inline delivery.

## Tests

Run the local storage tests and backend type check inside the backend container:

```sh
npx tsx src/tests/local-storage.test.ts
npm run check
```

The HTTP integration test is `src/tests/files.api.test.sh`. It requires a running backend and `FILE_TEST_EMAIL` / `FILE_TEST_PASSWORD`; set `BASE_URL` to override the default API URL. It exercises private upload/list/download/delete, ZIP acceptance, inline-preview rejection for ZIP, and the 10 MiB limit. Existing avatar tests remain available separately.

`src/tests/file.storage-paths.test.ts` exercises avatar and general-file service uploads, reads, and deletes against the configured separate storage directories. It creates and removes its own temporary database user.

