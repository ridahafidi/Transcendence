# Files Module Documentation

## 1. Overview

The Files module manages user avatar uploads and storage.

It supports:

- Uploading an avatar.
- Retrieving the authenticated user's avatar.
- Replacing an existing avatar.
- Deleting an avatar.
- Storing file metadata in PostgreSQL.
- Storing image files locally on disk.

The module follows the existing backend architecture:

**Route → Middleware → Controller → Service → Repository → PostgreSQL**

Local file operations are handled by the local storage service.

## 2. API Endpoints

All endpoints require authentication.

Base path: `/api/v1/me/avatar`

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/me/avatar` | Upload or replace avatar |
| GET | `/api/v1/me/avatar` | Retrieve current avatar |
| DELETE | `/api/v1/me/avatar` | Delete current avatar |

### Upload avatar

`POST /api/v1/me/avatar`

Content type: `multipart/form-data`

Required field:

- `avatar`: PNG or JPEG image.

Successful response: `201 Created`

Returns a success message and the stored file metadata.

If an avatar already exists, it is replaced.

### Retrieve avatar

`GET /api/v1/me/avatar`

Returns the image binary data with its corresponding `Content-Type`.

Successful response: `200 OK`

If the user has no avatar: `404 Not Found`.

### Delete avatar

`DELETE /api/v1/me/avatar`

Removes the user's avatar association, file metadata, and stored image.

Successful response: `200 OK`

If no avatar exists: `404 Not Found`.

## 3. Authentication

All avatar routes are protected by the existing authentication middleware.

The authenticated user's ID is obtained from:

`req.user.id`

Users can only manage their own avatars. The API does not accept an arbitrary owner ID from the request body.

## 4. File Upload and Validation

Multer handles multipart file uploads.

Current upload restrictions:

- Maximum file size: 5 MB.
- Maximum number of uploaded files: 1.
- Accepted MIME types: `image/png` and `image/jpeg`.
- Multipart field name: `avatar`.

The file service additionally checks image signatures:

- PNG: validates the PNG signature.
- JPG/JPEG: validates the JPEG start signature.

Files with an unsupported extension or invalid image signature are rejected.

Invalid image content returns `400 Bad Request`.

**Note:** Signature validation is not equivalent to fully decoding an image. A future improvement could use an image-processing library to validate the complete image structure.

## 5. Local Storage

The local storage service manages physical files.

Storage directory is configured through:

`LOCAL_STORAGE_PATH`

Example:

`/app/uploads/avatars/`

Responsibilities:

- Create the storage directory when needed.
- Save uploaded buffers.
- Generate unique UUID-based filenames.
- Read stored files.
- Delete stored files.

Stored filenames use the following format:

`UUID.extension`

Supported extensions:

- `png`
- `jpg`
- `jpeg`

Files are written without overwriting existing files.

## 6. Database Storage

The `files` table stores file metadata.

Relevant columns:

| Column | Description |
|---|---|
| `id` | File record identifier |
| `owner_id` | User who owns the file |
| `original_name` | Original upload filename |
| `stored_name` | Generated storage filename |
| `mime_type` | Image MIME type |
| `size_bytes` | File size |
| `storage_path` | Stored file path |
| `created_at` | Record creation timestamp |

The `users.avatar_file_id` column references the user's current avatar file.

The avatar relationship is maintained through the repository functions:

- `createFile()`
- `findUserAvatarFile()`
- `updateUserAvatar()`
- `clearUserAvatar()`
- `deleteFileRecord()`

## 7. Avatar Replacement

When a user uploads a new avatar:

1. Read the temporary uploaded file.
2. Validate its image signature.
3. Save a permanent copy using a generated filename.
4. Start a PostgreSQL transaction.
5. Retrieve the existing avatar record.
6. Insert the new file metadata.
7. Update `users.avatar_file_id`.
8. Commit the transaction.
9. Clean up the previous avatar.

The new avatar is committed before the old avatar is removed.

This ensures that a user does not lose their existing avatar when the database transaction fails.

## 8. Avatar Deletion

When a user deletes their avatar:

1. Retrieve the current avatar metadata.
2. Start a database transaction.
3. Clear `users.avatar_file_id`.
4. Commit the transaction.
5. Delete the associated file metadata.
6. Delete the physical image.

If the user has no avatar, the service returns `false` and the controller responds with `404 Not Found`.

## 9. Error Handling

The module uses the shared application error handling system.

Expected errors include:

| Situation | HTTP status |
|---|---|
| Unauthenticated request | 401 |
| Missing avatar upload | 400 |
| Invalid image content | 400 |
| Avatar not found | 404 |
| Unexpected server/database failure | 500 |

## 10. Tests

The module includes local storage, repository, service, and HTTP API tests.

### Local storage tests

- Save a file.
- Read and compare file contents.
- Delete a file.
- Reject invalid inputs.
- Handle nonexistent files.

### Repository integration tests

- Create file metadata.
- Find file by ID.
- Associate avatar with user.
- Retrieve user avatar.
- Clear avatar association.
- Delete file metadata.
- Verify foreign-key behavior.
- Verify transaction rollback.

### Avatar service integration tests

- Upload first avatar.
- Retrieve avatar.
- Replace existing avatar.
- Verify old metadata removal.
- Verify old physical file removal.
- Delete avatar.
- Handle users without avatars.

### HTTP API tests

Run:

`sh src/tests/avatar.api.test.sh`

The API test verifies:

- Valid PNG upload.
- Avatar retrieval and byte comparison.
- Avatar replacement.
- Replacement retrieval.
- Avatar deletion.
- `404` after deletion.

Invalid image content can be tested separately by uploading a text file renamed to `.png`. The expected response is `400 Bad Request`.

### TypeScript check

Run:

`npm run check`

## 11. Configuration and Dependencies

Required environment variable:

`LOCAL_STORAGE_PATH`

Dependencies used:

- `multer`: multipart upload handling.
- `pg`: PostgreSQL access.
- `@repo/shared`: shared schemas and application errors.
- Node.js filesystem APIs: local file storage.

## 12. Current Scope

The Files module currently focuses on user avatars and local storage.

It does not currently implement:

- Cloud storage.
- General-purpose file sharing.
- Workspace file permissions.
- Image resizing or compression.
- Complete image decoding and security scanning.

