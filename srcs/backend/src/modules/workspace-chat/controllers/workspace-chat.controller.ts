import type { Request, Response } from "express";

import {
  workspaceChatParamsSchema,
  messagePaginationSchema,
  createMessageSchema,
} from "@repo/contracts";

import { BadRequestError, UnauthorizedError } from "@/errors/http-errors";

import * as chatService from "@/modules/workspace-chat/services/workspace-chat.service";

export async function getWorkspaceMessages(req: Request, res: Response) {
  const userId = req.user?.id;

  if (!userId) {
    throw new UnauthorizedError("Authentication required");
  }

  const paramsValidation = workspaceChatParamsSchema.safeParse(req.params);

  if (!paramsValidation.success) {
    throw new BadRequestError("Invalid workspace ID", "INVALID_WORKSPACE_ID");
  }

  const queryValidation = messagePaginationSchema.safeParse(req.query);

  if (!queryValidation.success) {
    throw new BadRequestError(
      "Invalid message pagination parameters",
      "INVALID_PAGINATION",
    );
  }

  const { workspaceId } = paramsValidation.data;

  const { limit, before } = queryValidation.data;

  const result = await chatService.getWorkspaceMessages(
    workspaceId,
    userId,
    limit,
    before,
  );

  res.status(200).json({
    data: result,
  });
}
export async function createWorkspaceMessage(req: Request, res: Response) {
  const userId = req.user?.id;

  if (!userId) {
    throw new UnauthorizedError("Authentication required");
  }

  const paramsValidation = workspaceChatParamsSchema.safeParse(req.params);

  if (!paramsValidation.success) {
    throw new BadRequestError("Invalid workspace ID", "INVALID_WORKSPACE_ID");
  }

  const bodyValidation = createMessageSchema.safeParse(req.body);

  if (!bodyValidation.success) {
    throw new BadRequestError(
      "Invalid message content",
      "INVALID_MESSAGE_CONTENT",
    );
  }

  const { workspaceId } = paramsValidation.data;
  const { content } = bodyValidation.data;

  const message = await chatService.createWorkspaceMessage(
    workspaceId,
    userId,
    content,
  );

  res.status(201).json({
    data: message,
  });
}
