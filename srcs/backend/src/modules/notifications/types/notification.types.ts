export type NotificationType =
  | "FRIEND_REQUEST"
  | "FRIEND_REQUEST_ACCEPTED"
  | "WORKSPACE_ADDED"
  | "WORKSPACE_REMOVED"
  | "WORKSPACE_ROLE_CHANGED"
  | "TASK_ASSIGNED"
  | "WORKSPACE_MESSAGE"
  | "TASK_UNASSIGNED"
  | "DIRECT_MESSAGE";

export type NotificationEntityType =
  | "FRIENDSHIP"
  | "WORKSPACE"
  | "TASK"
  | "MESSAGE"
  | "CONVERSATION";

export interface CreateNotificationInput {
  userId: string;
  actorId: string;
  type: NotificationType;
  entityType: NotificationEntityType;
  entityId: string;
  message: string;
}

export type InsertNotificationInput = Omit<CreateNotificationInput, "actorId">;
export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  entityType: NotificationEntityType | null;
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
