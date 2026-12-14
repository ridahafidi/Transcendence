export interface DirectMessageSender {
  id: string;
  username: string;
  displayName: string | null;
  badgeColor: string;
}

export interface DirectMessage {
  id: string;
  conversationId: string;
  content: string;
  sender: DirectMessageSender;
  createdAt: string;
}

export interface MessagePaginationResult {
  hasMore: boolean;
  nextCursor: string | null;
}

export interface DirectMessagesResult {
  conversationId: string | null;
  messages: DirectMessage[];
  pagination: MessagePaginationResult;
}

export interface DirectChatAccess {
  friendshipId: string;
  conversationId: string | null;
}