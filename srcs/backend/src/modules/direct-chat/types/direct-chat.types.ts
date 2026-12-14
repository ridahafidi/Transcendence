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