import * as directChatRepository from
  "@/modules/direct-chat/repositories/direct-chat.repository";

import type {
  DirectConversation,
} from "@/modules/direct-chat/types/direct-chat.types";

export async function getConversationsByUserId(
  userId: string,
): Promise<DirectConversation[]> {
  return directChatRepository.getConversationsByUserId(
    userId,
  );
}