import type { Request, Response } from "express";
import * as workspaceService from "@/modules/workspace/workspace.service";
import { BadRequestError, UnauthorizedError } from "@/errors/http-errors";
import {
  paginationSchema,
  workspaceSchema,
  workspaceIdSchema,
  updateWorkspaceSchema,
} from "@repo/shared";

function requireUserId(req: Request): string {
  const userId = req.user?.id;
  if (!userId) throw new UnauthorizedError();
  return userId;
}

export async function getWorkspaces(req: Request, res: Response) {
  const userId = requireUserId(req);
  const validation = paginationSchema.safeParse(req.query);

  if (!validation.success) {
    throw new BadRequestError(
      "Invalid pagination parameters", // TODO:replace with zod data
      "INVALID_PAGINATION",
    );
  }

  const { page, limit } = validation.data;

  const result = await workspaceService.getWorkspacesByUserId(
    userId,
    page,
    limit,
  );

  res.status(200).json({ data: result });
}

export async function createWorkspace(req: Request, res: Response) {
  const validation = workspaceSchema.safeParse(req.body);

  if (!validation.success) {
    throw new BadRequestError(
      "Invalid workspace information", // TODO:replace with zod data
      "INVALID_WORKSPACE_INFO",
    );
  }
  const userId = requireUserId(req);
  const { name, description } = validation.data;
  const result = await workspaceService.createWorkspace(
    userId,
    name,
    description,
  );
  res.status(201).json({ data: result });
}

export async function deleteWorkspace(req: Request, res: Response) {
  const validation = workspaceIdSchema.safeParse(req.params);

  if (!validation.success) {
    throw new BadRequestError("Invalid workspace ID", "INVALID_WORKSPACE_ID");
  }

  const userId = requireUserId(req);
  const { workspaceId } = validation.data;

  await workspaceService.deleteWorkspace(workspaceId, userId);
  res.status(204).end();
}

export async function updateWorkspace(req: Request, res: Response) {
  const userId = requireUserId(req);

  const paramsValidation = workspaceIdSchema.safeParse(req.params);
  const bodyValidation = updateWorkspaceSchema.safeParse(req.body);

  if (!paramsValidation.success) {
    throw new BadRequestError("Invalid workspace ID", "INVALID_WORKSPACE_ID");
  }

  if (!bodyValidation.success) {
    throw new BadRequestError(
      "Invalid workspace data",
      "INVALID_WORKSPACE_DATA",
    );
  }

  const { workspaceId } = paramsValidation.data;
  const result = await workspaceService.updateWorkspace(
    workspaceId,
    userId,
    bodyValidation.data,
  );

  res.status(200).json({ data: result });
}
