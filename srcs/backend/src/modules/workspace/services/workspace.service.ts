import * as workspaceRepository from "@/modules/workspace/repositories/workspace.repository";
import type { UpdateWorkspaceInput } from "@repo/shared";
import { NotFoundError } from "@/errors/http-errors";
import { revokeDeletedWorkspace } from "@/realtime/emitters/workspace.emitter";
import {
  invalidateUsersDashboards,
  invalidateWorkspaceDashboard,
} from "@/realtime/emitters/dashboard.emitter";
import * as dashboardRepository  from "@/modules/dashboard/repositories/dashboard.repository";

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
  const workspaces = await workspaceRepository.createWorkspace(
    ownerId,
    name,
    description,
  );
  await invalidateUsersDashboards([ownerId]);
  return workspaces;
}

export async function deleteWorkspace(workspaceId: string, userId: string) {
  const memberIds =
    await dashboardRepository.getMemberIdsByWorkspace(workspaceId);
  await workspaceRepository.deleteWorkspace(workspaceId, userId);
  revokeDeletedWorkspace(workspaceId);
  await invalidateUsersDashboards(memberIds);
}

export async function updateWorkspace(
  workspaceId: string,
  userId: string,
  data: UpdateWorkspaceInput,
) {
  const result = await workspaceRepository.updateWorkspace(
    workspaceId,
    userId,
    data,
  );
  await invalidateWorkspaceDashboard(workspaceId);
  return result;
}
