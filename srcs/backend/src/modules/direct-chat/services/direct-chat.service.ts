import * as directChatRepository from "@/modules/direct-chat/repositories/direct-chat.repository";

import type { DirectConversation } from "@/modules/direct-chat/types/direct-chat.types";
import {
  BadRequestError,
  ForbiddenError,
} from "@/errors/http-errors";

import type {
  DirectMessagesResult,
} from "@/modules/direct-chat/types/direct-chat.types";
export async function getConversationsByUserId(
  userId: string,
): Promise<DirectConversation[]> {
  return directChatRepository.getConversationsByUserId(userId);
}
export async function getDirectMessages(
  userId: string,
  friendId: string,
  limit: number,
  before?: string,
): Promise<DirectMessagesResult> {
  if (userId === friendId) {
    throw new BadRequestError(
      "Cannot open a conversation with yourself",
      "INVALID_CHAT_PARTICIPANT",
    );
  }

  const access = await directChatRepository.getDirectChatAccess(
    userId,
    friendId,
  );

  if (!access) {
    throw new ForbiddenError(
      "Direct chat access denied",
      "DIRECT_CHAT_ACCESS_DENIED",
    );
  }

  if (!access.conversationId) {
    return {
      conversationId: null,
      messages: [],
      pagination: {
        hasMore: false,
        nextCursor: null,
      },
    };
  }

  const rows = await directChatRepository.getDirectMessages(
    access.conversationId,
    userId,
    friendId,
    limit + 1,
    before,
  );

  const hasMore = rows.length > limit;

  const messages = rows.slice(0, limit);

  const nextCursor = hasMore ? messages[messages.length - 1].id : null;

  messages.reverse();

  return {
    conversationId: access.conversationId,
    messages,
    pagination: {
      hasMore,
      nextCursor,
    },
  };
}
