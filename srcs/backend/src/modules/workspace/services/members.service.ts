import * as membersRepository from "@/modules/workspace/repositories/members.repository";
import { ConflictError, ForbiddenError, NotFoundError } from "@/errors/http-errors";
import type { AddMemberInput, UpdateMemberRoleInput} from "@repo/shared";
import { logActivity } from "@/modules/analytics/services/activity.service";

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

  try {
    const result = await membersRepository.addMember(
      workspaceId,
      targetUser.id,
      data.role,
    );

    if (!result) {
      throw new ForbiddenError("You do not have permission to add this member");
    }
    await logActivity({
      userId: requesterId,
      workspaceId,
      action: "workspace.member_added",
      entityType: "workspace_member",
      entityId: targetUser.id,
      metadata: {
        targetUserId: targetUser.id,
        role: result.role,
      },
    });
    return result;
  } catch (error) {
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
  }
}
export async function updateMemberRole(
  workspaceId: string,
  requesterId: string,
  targetUserId: string,
  data: UpdateMemberRoleInput,
) {
  const result = await membersRepository.updateMemberRole(
    workspaceId,
    requesterId,
    targetUserId,
    data.role,
  );

  if (!result) {
    throw new ForbiddenError(
      "Cannot update this member's role",
    );
  }

  await logActivity({
    userId: requesterId,
    workspaceId,
    action: "workspace.member_role_updated",
    entityType: "workspace_member",
    entityId: targetUserId,
    metadata: {
      targetUserId,
      newRole: result.role,
    },
  });

  return result;
}

export async function removeMember(
  workspaceId: string,
  requesterId: string,
  targetUserId: string,
): Promise<void> {
  const removed = await membersRepository.removeMember(
    workspaceId,
    requesterId,
    targetUserId,
  );

  if (!removed) {
    throw new ForbiddenError(
      "Cannot remove this workspace member",
    );
  }

  await logActivity({
    userId: requesterId,
    workspaceId,
    action: "workspace.member_removed",
    entityType: "workspace_member",
    entityId: targetUserId,
    metadata: {
      targetUserId,
    },
  });

}