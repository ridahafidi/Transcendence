import * as workspaceRepository from "@/modules/workspace/workspace.repository";
import { BadRequestError } from "@/errors/http-errors";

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
  if (!name || typeof name != "string" || !name.trim() || name.length < 2) {
    // !
    throw new BadRequestError(
      "Workspace name is not valid",
      "INVALID_WORKSPACE_NAME",
    );
  }

  const workspaces = await workspaceRepository.createWorkspace(
    ownerId,
    name,
    description,
  );

  return workspaces;
}