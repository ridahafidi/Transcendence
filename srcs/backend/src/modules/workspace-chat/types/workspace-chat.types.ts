export interface MessageSender {
  id: string;
  username: string;
  displayName: string | null;
  badgeColor: string;
}

export interface WorkspaceMessage {
  id: string;
  workspaceId: string;
  content: string;
  sender: MessageSender;
  createdAt: string;
}

export interface MessagePaginationResult {
  hasMore: boolean;
  nextCursor: string | null;
}

export interface WorkspaceMessagesResult {
  messages: WorkspaceMessage[];
  pagination: MessagePaginationResult;
}

export type WorkspaceMessageRow = Omit<
  WorkspaceMessage,
  "createdAt"
> & {
  createdAt: Date;
};