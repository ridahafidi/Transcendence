import type { Request, Response } from "express";

import * as directChatService from "@/modules/direct-chat/services/direct-chat.service";

export async function getConversations(req: Request, res: Response) {
  const conversations = await directChatService.getConversationsByUserId(
    req.user!.id,
  );

  res.status(200).json({
    data: conversations,
  });
}
