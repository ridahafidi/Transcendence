import * as taskRepository from "@/modules/task/repositories/task.repository";
import * as membersRepository from "@/modules/workspace/repositories/members.repository";
import { ForbiddenError } from "@/errors/http-errors";

export async function getTasks(workspaceId: string, requesterId: string) {
  const role = await membersRepository.getMemberRole(workspaceId, requesterId);

  if (!role) {
    throw new ForbiddenError("You are not a member of this workspace");
  }

  return await taskRepository.getTasks(workspaceId, requesterId);
}
