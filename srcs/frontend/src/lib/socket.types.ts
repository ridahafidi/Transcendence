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
  userId?: string
  type: string
  entityType: string | null
  entityId: string | null
  message: string
  isRead: boolean
  createdAt: string
}

export type SocketAck =
  | { success: true }
  | { success: false; error: { code: string; message: string } }

export interface DirectMessageEventPayload {
  message: ChatMessagePayload
  recipientId: string
}

export interface PresenceUpdatePayload {
  userId: string
  isOnline: boolean
}

export interface AssistantReplyPayload {
  id: string
  text: string
  toolsUsed?: string[]
}

export interface AssistantChunkPayload {
  id: string
  text: string
}

export interface AssistantErrorPayload {
  id: string | null
  message: string
}

export type PresenceGetAck =
  | { success: true; data: { onlineFriendIds: string[] } }
  | { success: false; error: { code: string; message: string } }

export interface ServerToClientEvents {
  'notification:new': (notification: NotificationPayload) => void
  'notification:read': (payload: { id: string }) => void
  'notification:read_all': (payload: { updatedCount: number }) => void
  'notification:deleted': (payload: { id: string }) => void
  'message:new': (message: ChatMessagePayload) => void
  'workspace:message:new': (message: ChatMessagePayload) => void
  'workspace:access_revoked': (payload: { workspaceId: string }) => void
  'workspace:member_roles_changed': (payload: { workspaceId: string }) => void
  'direct:message:new': (payload: DirectMessageEventPayload) => void
  'dm:message:new': (message: ChatMessagePayload) => void
  'presence:update': (payload: PresenceUpdatePayload) => void
  'dashboard:invalidate': () => void
  'assistant:chunk': (payload: AssistantChunkPayload) => void
  'assistant:reply': (payload: AssistantReplyPayload) => void
  'assistant:error': (payload: AssistantErrorPayload) => void
  'assistant:typing': (payload: { id: string }) => void
}

export interface ClientToServerEvents {
  'workspace:join': (
    payload: { workspaceId: string },
    ack: (response: SocketAck) => void,
  ) => void
  'workspace:leave': (
    payload: { workspaceId: string },
    ack: (response: SocketAck) => void,
  ) => void
  'presence:get': (ack: (response: PresenceGetAck) => void) => void
  'dm:join': (conversationId: string) => void
  'dm:leave': (conversationId: string) => void
  'assistant:message': (payload: { id: string; text: string; workspaceId: string | null }) => void
}
