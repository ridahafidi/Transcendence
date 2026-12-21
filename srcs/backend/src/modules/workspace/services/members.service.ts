import * as membersRepository from "@/modules/workspace/repositories/members.repository";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/errors/http-errors";
import type { AddMemberInput, UpdateMemberRoleInput } from "@repo/contracts";

import {
  emitWorkspaceMemberRolesChanged,
  revokeWorkspaceAccess,
} from "@/realtime/emitters/workspace.emitter";

import type { Notification } from "@/modules/notifications/types/notification.types";
import { pool } from "@/config/database";
import { emitNewNotification } from "@/realtime/emitters/notification.emitter";
import * as notificationService from "@/modules/notifications/services/notification.service";
import { getWorkspaceName } from "../repositories/workspace.repository";
import { invalidateWorkspaceDashboard } from "@/realtime/emitters/dashboard.emitter";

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

export async function addMember(
  workspaceId: string,
  requesterId: string,
  data: AddMemberInput,
) {
  const requesterRole = await membersRepository.getMemberRole(
    workspaceId,
    requesterId,
  );

  if (
    requesterRole !== "OWNER" &&
    !(requesterRole === "MODERATOR" && data.role === "MEMBER")
  ) {
    throw new ForbiddenError("You do not have permission to add this member");
  }

  const targetUser = await membersRepository.findUserByUsername(data.username);

  if (!targetUser) {
    throw new NotFoundError("User not found"); // check if the user already in this workspace
  }
  const client = await pool.connect();
  let result;
  let notification: Notification | null = null;

  try {
    await client.query("BEGIN");
    result = await membersRepository.addMember(
      workspaceId,
      targetUser.id,
      data.role,
      client,
    );

    if (!result) {
      throw new ForbiddenError("You do not have permission to add this member");
    }

    const workspaceName = await getWorkspaceName(workspaceId, client);
    notification = await notificationService.createNotification(
      {
        userId: targetUser.id,
        actorId: requesterId,
        type: "WORKSPACE_ADDED",
        entityType: "WORKSPACE",
        entityId: workspaceId,
        message: `You have been added to the workspace "${workspaceName}"`,
      },
      client,
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "23505" &&
      "constraint" in error &&
      error.constraint === "workspace_members_workspace_id_user_id_key"
    ) {
      throw new ConflictError("User is already a member of this workspace");
    }

    throw error;
  } finally {
    client.release();
  }
  emitNewNotification(notification);
  await invalidateWorkspaceDashboard(workspaceId);
  return result;
}

export async function updateMemberRole(
  workspaceId: string,
  requesterId: string,
  targetUserId: string,
  data: UpdateMemberRoleInput,
) {
  const client = await pool.connect();
  let notification: Notification | null = null;
  let result;

  try {
    await client.query("BEGIN");
    result = await membersRepository.updateMemberRole(
      workspaceId,
      requesterId,
      targetUserId,
      data.role,
      client,
    );

    if (!result) {
      throw new ForbiddenError("Cannot update this member's role");
    }
    const workspaceName = await getWorkspaceName(workspaceId, client);
    notification = await notificationService.createNotification(
      {
        userId: targetUserId,
        actorId: requesterId,
        type: "WORKSPACE_ROLE_CHANGED",
        entityType: "WORKSPACE",
        entityId: workspaceId,
        message: `Your role in the workspace ${workspaceName} has been updated to ${data.role}`,
      },
      client,
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  emitNewNotification(notification);
  emitWorkspaceMemberRolesChanged(workspaceId, [requesterId, targetUserId]);
  return result;
}

export async function transferOwnership(
  workspaceId: string,
  requesterId: string,
  targetUserId: string,
) {
  const requesterRole = await membersRepository.getMemberRole(
    workspaceId,
    requesterId,
  );

  if (requesterRole !== "OWNER") {
    throw new ForbiddenError("Only the workspace owner can transfer ownership");
  }

  if (requesterId === targetUserId) {
    throw new BadRequestError(
      "You already own this workspace",
      "INVALID_OWNERSHIP_TRANSFER",
    );
  }

  const client = await pool.connect();
  let notification: Notification | null = null;

  try {
    await client.query("BEGIN");
    const updatedMembers = await membersRepository.transferOwnership(
      workspaceId,
      requesterId,
      targetUserId,
      client,
    );

    if (!updatedMembers) {
      throw new ConflictError(
        "Ownership could not be transferred. Verify the target is active and you are still the owner",
      );
    }

    const workspaceName = await getWorkspaceName(workspaceId, client);

    notification = await notificationService.createNotification(
      {
        userId: targetUserId,
        actorId: requesterId,
        type: "WORKSPACE_ROLE_CHANGED",
        entityType: "WORKSPACE",
        entityId: workspaceId,
        message: `You are now the owner of the workspace "${workspaceName}"`,
      },
      client,
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  emitNewNotification(notification);
  emitWorkspaceMemberRolesChanged(workspaceId, [requesterId, targetUserId]);

  return {
    previousOwnerId: requesterId,
    newOwnerId: targetUserId,
    formerOwnerRole: "MODERATOR" as const,
  };
}

export async function removeMember(
  workspaceId: string,
  requesterId: string,
  targetUserId: string,
): Promise<void> {
  const client = await pool.connect();
  let notification: Notification | null = null;

  try {
    await client.query("BEGIN");
    const removed = await membersRepository.removeMember(
      workspaceId,
      requesterId,
      targetUserId,
      client,
    );

    if (!removed) {
      throw new ForbiddenError("Cannot remove this workspace member");
    }
    const workspaceName = await getWorkspaceName(workspaceId, client);
    notification = await notificationService.createNotification(
      {
        userId: targetUserId,
        actorId: requesterId,
        type: "WORKSPACE_REMOVED",
        entityType: "WORKSPACE",
        entityId: workspaceId,
        message: `You have been removed from the workspace "${workspaceName}"`,
      },
      client,
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  revokeWorkspaceAccess(workspaceId, targetUserId);
  emitNewNotification(notification);
  await invalidateWorkspaceDashboard(workspaceId, [targetUserId]);
}
