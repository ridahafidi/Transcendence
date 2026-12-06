import type { Request, Response } from "express";
import * as workspaceService from "@/modules/workspace/workspace.service";
import { BadRequestError, UnauthorizedError } from "@/errors/http-errors";
import { paginationSchema, workspaceSchema } from "@repo/shared";

export async function getWorkspaces(req: Request, res: Response) {
  const userId = req.user?.id;
  if (!userId) throw new UnauthorizedError("Authentication required");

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
  const ownerId = req.user?.id;
  if (!ownerId) throw new UnauthorizedError("Authentication required");

  const validation = workspaceSchema.safeParse(req.body);

  if (!validation.success) {
    throw new BadRequestError(
      "Invalid workspace information", // TODO:replace with zod data
      "INVALID_WORKSPACE_INFO",
    );
  }

  const { name, description } = validation.data;
  const result = await workspaceService.createWorkspace(
    ownerId,
    name,
    description,
  );
  res.status(201).json({ data: result });
}
