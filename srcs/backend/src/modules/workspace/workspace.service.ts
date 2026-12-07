import * as workspaceRepository from "@/modules/workspace/workspace.repository";
import type { UpdateWorkspaceInput } from "@repo/shared";

export async function getWorkspacesByUserId(
  userId: string,
  page: number,
  limit: number,
) {
  const workspaces = await workspaceRepository.getWorkspacesByUserId(
    userId,
    page,
    limit,
  );

  return workspaces;
}
export async function createWorkspace(
  ownerId: string,
  name: string,
  description: string | undefined,
) {
  const workspaces = await workspaceRepository.createWorkspace(
    ownerId,
    name,
    description,
  );

  return workspaces;
}

export async function deleteWorkspace(workspaceId: string, userId: string) {
  await workspaceRepository.deleteWorkspace(workspaceId, userId);
}

export async function updateWorkspace(
  workspaceId: string,
  userId: string,
  data: UpdateWorkspaceInput,
) {
  return await workspaceRepository.updateWorkspace(workspaceId, userId, data);
}