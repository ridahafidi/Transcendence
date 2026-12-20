import * as workspaceChat from "@/modules/workspace-chat/repositories/workspace-chat.repository";

import { ForbiddenError } from "@/errors/http-errors";

import type {
  WorkspaceMessagesResult,
  WorkspaceMessage,
} from "@/modules/workspace-chat/types/workspace-chat.types";
import { emitWorkspaceMessage } from "@/realtime/emitters/workspace.emitter";
import { invalidateWorkspaceDashboard } from "@/realtime/emitters/dashboard.emitter";

export async function canAccessWorkspaceChat(
  workspaceId: string,
  userId: string,
) {
  const conversation = await workspaceChat.getWorkspaceConversation(
    workspaceId,
    userId,
  );

  return conversation !== null;
}

export async function getWorkspaceMessages(
  workspaceId: string,
  userId: string,
  limit: number,
  before?: string,
): Promise<WorkspaceMessagesResult> {
  const conversation = await workspaceChat.getWorkspaceConversation(
    workspaceId,
    userId,
  );

  if (!conversation) {
    throw new ForbiddenError(
      "Workspace access denied",
      "WORKSPACE_ACCESS_DENIED",
    );
  }

  const rows = await workspaceChat.getWorkspaceMessages(
    conversation.id,
    userId,
    limit + 1,
    before,
  );

  const hasMore = rows.length > limit;

  const messages = rows.slice(0, limit);

  const nextCursor = hasMore ? (messages.at(-1)?.id ?? null) : null;

  messages.reverse();

  return {
    messages,
    pagination: {
      hasMore,
      nextCursor,
    },
  };
}
export async function createWorkspaceMessage(
  workspaceId: string,
  userId: string,
  content: string,
): Promise<WorkspaceMessage> {
  const message = await workspaceChat.createWorkspaceMessage(
    workspaceId,
    userId,
    content,
  );

  if (!message) {
    throw new ForbiddenError(
      "Workspace access denied",
      "WORKSPACE_ACCESS_DENIED",
    );
  }

  try {
    emitWorkspaceMessage(message);
  } catch (error) {
    console.error("[Socket.IO] FAILED to broadcast message", error);
  }
  await invalidateWorkspaceDashboard(workspaceId);
  return message;
}
