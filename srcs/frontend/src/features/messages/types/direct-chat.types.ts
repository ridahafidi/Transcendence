export interface DirectMessageSender {
  id: string
  username: string
  displayName: string | null
  badgeColor: string
}

export interface DirectMessage {
  id: string
  conversationId: string
  content: string
  sender: DirectMessageSender
  createdAt: string
}

export interface DirectMessagesPagination {
  hasMore: boolean
  nextCursor: string | null
}

export interface DirectMessagesResponse {
  conversationId: string | null
  messages: DirectMessage[]
  pagination: DirectMessagesPagination
}

export interface DirectChatFriend {
  id: string
  username: string
  displayName: string | null
  badgeColor: string
  avatarFileId: string | null
}

export interface DirectLastMessage {
  id: string
  content: string
  senderId: string
  createdAt: string
}

export interface DirectConversation {
  id: string
  friend: DirectChatFriend
  lastMessage: DirectLastMessage
}
