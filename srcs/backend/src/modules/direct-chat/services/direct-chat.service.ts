import * as directChatRepository from "@/modules/direct-chat/repositories/direct-chat.repository";

import type { DirectConversation } from "@/modules/direct-chat/types/direct-chat.types";
import { BadRequestError, ForbiddenError } from "@/errors/http-errors";

import type {
  DirectMessagesResult,
  DirectMessage,
  CreateDirectMessageData,
} from "@/modules/direct-chat/types/direct-chat.types";

import { emitDirectMessage } from "@/realtime/emitters/direct-chat.emitter";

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
  ); // checks if the two users are already accepted friends

  if (!access) {
    throw new ForbiddenError(
      "Direct chat access denied",
      "DIRECT_CHAT_ACCESS_DENIED",
    );
  }

  if (!access.conversationId) {
    // if the conversation is empty return null,
    // once the first msg is sent it will create a new convo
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

export async function createDirectMessage(
  data: CreateDirectMessageData,
): Promise<DirectMessage> {
  const { userId, friendId } = data;

  if (userId === friendId) {
    throw new BadRequestError(
      "Cannot send a message to yourself",
      "INVALID_CHAT_PARTICIPANT",
    );
  }

  const message = await directChatRepository.createDirectMessage(data);

  if (!message) {
    throw new ForbiddenError(
      "Direct chat access denied",
      "DIRECT_CHAT_ACCESS_DENIED",
    );
  }

  try {
    emitDirectMessage(message, friendId);
  } catch (error) {
    console.error("[Socket.IO] Failed to broadcast direct message", error);
  }

  return message;
}
