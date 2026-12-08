import * as membersRepository from "@/modules/workspace/repositories/members.repository";
import { ForbiddenError, NotFoundError } from "@/errors/http-errors";

export async function getMembers(workspaceId: string, userId: string) {
  const result = await membersRepository.getMembers(workspaceId, userId);

  if (!result.isMember || !result.workspaceExists) {
    throw new ForbiddenError(
      "You do not have permission to view this workspace",
      "WORKSPACE_ACCESS_DENIED",
    );
  }

  return result.members;
}
