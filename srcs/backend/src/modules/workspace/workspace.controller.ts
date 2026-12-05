import type { Request, Response } from "express";
import * as workspaceService from "@/modules/workspace/workspace.service";
import { UnauthorizedError } from "@/errors/http-errors";

export async function getWorkspaces(req: Request, res: Response) {
  const userId = req.user?.id;
  if (!userId) throw new UnauthorizedError("Authentication required");

  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 8));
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

  const { name, description } = req.body;

  const result = await workspaceService.createWorkspace(
    ownerId,
    name,
    description,
  );
  res.status(201).json({ data: result });
}
