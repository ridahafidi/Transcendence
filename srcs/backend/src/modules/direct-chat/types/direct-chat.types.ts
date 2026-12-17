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

export interface CreateDirectMessageData {
  userId: string;
  friendId: string;
  content: string;
}

export interface DirectChatFriend {
  id: string;
  username: string;
  displayName: string | null;
  badgeColor: string;
  avatarFileId: string | null;
}

export interface LastMessage {
  id: string;
  content: string;
  senderId: string;
  createdAt: string;
}

export interface DirectConversation {
  id: string;
  friend: DirectChatFriend;
  lastMessage: LastMessage;
}

export interface DirectMessageEvent {
  message: DirectMessage;
  recipientId: string;
}