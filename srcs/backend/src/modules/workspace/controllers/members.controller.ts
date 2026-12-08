import type { Request, Response } from "express";
import * as membersService from "@/modules/workspace/services/members.service";
import { BadRequestError } from "@/errors/http-errors";
import { workspaceIdSchema } from "@repo/shared";

export async function getMembers(req: Request, res: Response) {
  const validation = workspaceIdSchema.safeParse(req.params);

  if (!validation.success) {
    throw new BadRequestError("Invalid workspace ID", "INVALID_WORKSPACE_ID");
  }

  const { workspaceId } = validation.data;

  const result = await membersService.getMembers(workspaceId, req.user!.id);

  res.status(200).json({ data: result });
}
