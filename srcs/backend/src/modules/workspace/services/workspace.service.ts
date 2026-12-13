import * as workspaceRepository from "@/modules/workspace/repositories/workspace.repository";
import type { UpdateWorkspaceInput } from "@repo/shared";
import { NotFoundError } from "@/errors/http-errors";
import { logActivity } from "@/modules/analytics/services/activity.service";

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

export async function getWorkspaceById(workspaceId: string, userId: string) {
  const workspace = await workspaceRepository.getWorkspaceById(
    workspaceId,
    userId,
  );

  if (!workspace) {
    throw new NotFoundError("Workspace not found", "WORKSPACE_NOT_FOUND");
  }

  return workspace;
}

export async function createWorkspace(
  ownerId: string,
  name: string,
  description: string | undefined,
) {
  const workspace = await workspaceRepository.createWorkspace(
    ownerId,
    name,
    description,
  );
  
  await logActivity({
    userId: ownerId,
    workspaceId: workspace.id,
    action: "workspace.created",
    entityType: "workspace",
    entityId: workspace.id,
    metadata: {
      name: workspace.name,
    },
  });

  return workspace;
}

export async function deleteWorkspace(workspaceId: string, userId: string) {
  const deletedWorkspace = await workspaceRepository.deleteWorkspace(workspaceId, userId);

  await logActivity({
    userId,
    workspaceId,
    action: "workspace.deleted",
    entityType: "workspace",
    entityId: workspaceId,
    metadata: {
      name: deletedWorkspace.name,
      workspaceId: deletedWorkspace.id,
    },
  });

}

export async function updateWorkspace(
  workspaceId: string,
  userId: string,
  data: UpdateWorkspaceInput,
) {
  const workspace = await workspaceRepository.updateWorkspace(workspaceId, userId, data);
  await logActivity({
    userId,
    workspaceId,
    action: "workspace.updated",
    entityType: "workspace",
    entityId: workspaceId,
    metadata: {
      updatedFields: Object.keys(data),
    },
  });

  return workspace;
}