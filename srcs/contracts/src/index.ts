// Authentication
export * from "./auth/login.schema";
export * from "./auth/register.schema";

// Identity
export * from "./identity/email.schema";
export * from "./identity/password.schema";
export * from "./identity/username.schema";

// Users
export * from "./users/profile-update.schema";
export * from "./users/email-update.schema";
export * from "./users/password-update.schema";

// Common
export * from "./common/database-id.schema";
export * from "./common/pagination.schema";

// Workspaces
export * from "./workspaces/workspace.schema";
export * from "./workspaces/members.schema";
export * from "./workspaces/file-upload.schema";

// Tasks
export * from "./tasks/task.schema";

// Chat
export * from "./chat/direct-chat.schema";
export * from "./chat/workspace-chat.schema";

// Notifications
export * from "./notifications/notification.schema";

// Dashboard
export * from "./dashboard/dashboard.schema"

export {
    MAX_FILE_SIZE,
    supportedExtensionSchema,
    MIMETypeSchema,
    extensionToMIMETypeMap,
    previewableMIMETypes,
    fileNameSchema,
    normalizedMIMETypeSchema,
    fileMetadataValidationSchema,
    generalFileReadSchema
} from './workspaces/file-upload.schema';

export type {
    SupportedExtension,
    SupportedMIMEType,
} from './workspaces/file-upload.schema';
