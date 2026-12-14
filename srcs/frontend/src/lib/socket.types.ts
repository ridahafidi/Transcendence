export interface ChatMessageSender {
  id: string
  username: string
  displayName: string | null
  badgeColor?: string
}

export interface ChatMessagePayload {
  id: string
  workspaceId?: string
  conversationId?: string
  content: string
  createdAt: string
  sender?: ChatMessageSender
  senderId?: string
  senderUsername?: string
  senderDisplayName?: string | null
  senderBadgeColor?: string
}

export interface NotificationPayload {
  id: string
  type: string
  entityType: string | null
  entityId: string | null
  message: string
  isRead: boolean
  createdAt: string
}

export interface ServerToClientEvents {
  'notification:new': (notification: NotificationPayload) => void
  'notification:read': (payload: { id?: string; all?: boolean }) => void
  'workspace:message:new': (message: ChatMessagePayload) => void
  'dm:message:new': (message: ChatMessagePayload) => void
}

export interface ClientToServerEvents {
  'workspace:join': (workspaceId: string) => void
  'workspace:leave': (workspaceId: string) => void
  'dm:join': (conversationId: string) => void
  'dm:leave': (conversationId: string) => void
}
