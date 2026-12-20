import type { Request, Response } from "express";

import * as directChatService from "@/modules/direct-chat/services/direct-chat.service";

import {
  directChatParamsSchema,
  messagePaginationSchema,
  createDirectMessageSchema,
} from "@repo/contracts";

import { BadRequestError } from "@/errors/http-errors";

export async function getConversations(req: Request, res: Response) {
  const conversations = await directChatService.getConversationsByUserId(
    req.user!.id,
  );

  res.status(200).json({
    data: conversations,
  });
}
export async function getDirectMessages(req: Request, res: Response) {
  const paramsValidation = directChatParamsSchema.safeParse(req.params);

  if (!paramsValidation.success) {
    throw new BadRequestError("Invalid friend ID", "INVALID_FRIEND_ID");
  }

  const queryValidation = messagePaginationSchema.safeParse(req.query);

  if (!queryValidation.success) {
    throw new BadRequestError(
      "Invalid message pagination parameters",
      "INVALID_PAGINATION",
    );
  }

  const { friendId } = paramsValidation.data;
  const { limit, before } = queryValidation.data;

  const result = await directChatService.getDirectMessages(
    req.user!.id,
    friendId,
    limit,
    before,
  );

  res.status(200).json({
    data: result,
  });
}

export async function createDirectMessage(req: Request, res: Response) {
  const paramsValidation = directChatParamsSchema.safeParse(req.params);

  if (!paramsValidation.success) {
    throw new BadRequestError("Invalid friend ID", "INVALID_FRIEND_ID");
  }

  const bodyValidation = createDirectMessageSchema.safeParse(req.body);

  if (!bodyValidation.success) {
    throw new BadRequestError(
      "Invalid message content",
      "INVALID_MESSAGE_CONTENT",
    );
  }

  const { friendId } = paramsValidation.data;
  const { content } = bodyValidation.data;
  const userId = req.user!.id;

  const message = await directChatService.createDirectMessage({
    userId,
    friendId,
    content,
  });

  res.status(201).json({
    data: message,
  });
}
