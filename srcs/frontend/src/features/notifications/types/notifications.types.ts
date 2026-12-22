export type KnownNotificationType =
  | 'FRIEND_REQUEST'
  | 'FRIEND_REQUEST_ACCEPTED'
  | 'WORKSPACE_ADDED'
  | 'WORKSPACE_REMOVED'
  | 'WORKSPACE_ROLE_CHANGED'
  | 'TASK_ASSIGNED'
  | 'TASK_UNASSIGNED'
  | 'DIRECT_MESSAGE'

export type NotificationType = KnownNotificationType | (string & {})

export type NotificationEntityType =
  | 'FRIENDSHIP'
  | 'WORKSPACE'
  | 'TASK'
  | 'CONVERSATION'
  | (string & {})

export interface NotificationItem {
  id: string
  userId: string
  type: NotificationType
  entityType: NotificationEntityType | null
  entityId: string | null
  message: string
  isRead: boolean
  createdAt: string
}

export interface NotificationPagination {
  hasMore: boolean
  nextCursor: string | null
}

export interface NotificationHistoryResponse {
  notifications: NotificationItem[]
  pagination: NotificationPagination
}
