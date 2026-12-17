export type NotificationType =
  | "FRIEND_REQUEST"
  | "FRIEND_REQUEST_ACCEPTED"
  | "WORKSPACE_ADDED"
  | "WORKSPACE_REMOVED"
  | "WORKSPACE_ROLE_CHANGED"
  | "TASK_ASSIGNED"
  | "TASK_UNASSIGNED"
  | "DIRECT_MESSAGE";

export type NotificationEntityType =
  | "FRIENDSHIP"
  | "WORKSPACE"
  | "TASK"
  | "CONVERSATION";

export interface Notification {
  id: string;
  userId: string;
  type: string;
  entityType: string | null;
  entityId: string | null;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationHistory {
  notifications: Notification[];

  pagination: {
    hasMore: boolean;
    nextCursor: string | null;
  };
}