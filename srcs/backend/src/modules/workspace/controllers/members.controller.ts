import type { Request, Response } from "express";
import * as membersService from "@/modules/workspace/services/members.service";
import { BadRequestError } from "@/errors/http-errors";
import {
  workspaceIdSchema,
  addMemberSchema,
  memberParamsSchema,
  updateMemberRoleSchema,
} from "@repo/contracts";

export async function getMembers(req: Request, res: Response) {
  const validation = workspaceIdSchema.safeParse(req.params);

  if (!validation.success) {
    throw new BadRequestError("Invalid workspace ID", "INVALID_WORKSPACE_ID");
  }

  const { workspaceId } = validation.data;

  const result = await membersService.getMembers(workspaceId, req.user!.id);

  res.status(200).json({ data: result });
}

export async function addMember(req: Request, res: Response) {
  const paramsValidation = workspaceIdSchema.safeParse(req.params);
  const bodyValidation = addMemberSchema.safeParse(req.body);

  if (!paramsValidation.success) {
    throw new BadRequestError("Invalid workspace ID", "INVALID_WORKSPACE_ID");
  }

  if (!bodyValidation.success) {
    throw new BadRequestError("Invalid member data", "INVALID_MEMBER_DATA");
  }

  const { workspaceId } = paramsValidation.data;

  const result = await membersService.addMember(
    workspaceId,
    req.user!.id,
    bodyValidation.data,
  );

  res.status(201).json({ data: result });
}
export async function updateMemberRole(req: Request, res: Response) {
  const paramsValidation = memberParamsSchema.safeParse(req.params);

  const bodyValidation = updateMemberRoleSchema.safeParse(req.body);

  if (!paramsValidation.success) {
    throw new BadRequestError(
      "Invalid member parameters",
      "INVALID_MEMBER_PARAMS",
    );
  }

  if (!bodyValidation.success) {
    throw new BadRequestError("Invalid member role", "INVALID_MEMBER_ROLE");
  }

  const { workspaceId, userId } = paramsValidation.data;

  const result = await membersService.updateMemberRole(
    workspaceId,
    req.user!.id,
    userId,
    bodyValidation.data,
  );

  res.status(200).json({ data: result });
}

export async function transferOwnership(req: Request, res: Response) {
  const validation = memberParamsSchema.safeParse(req.params);

  if (!validation.success) {
    throw new BadRequestError(
      "Invalid member parameters",
      "INVALID_MEMBER_PARAMS",
    );
  }

  const { workspaceId, userId } = validation.data;
  const result = await membersService.transferOwnership(
    workspaceId,
    req.user!.id,
    userId,
  );

  res.status(200).json({ data: result });
}

export async function removeMember(
  req: Request,
  res: Response,
) {

  const validation =
    memberParamsSchema.safeParse(req.params);

  if (!validation.success) {
    throw new BadRequestError(
      "Invalid member parameters",
      "INVALID_MEMBER_PARAMS",
    );
  }

  const { workspaceId, userId } = validation.data;

  await membersService.removeMember(
    workspaceId,
    req.user!.id,
    userId,
  );

  res.status(204).send();
}