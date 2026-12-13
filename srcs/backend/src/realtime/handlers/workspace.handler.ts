import { workspaceChatParamsSchema } from "@repo/shared";

import type { AppSocket } from "@/realtime/socket.types";

import { workspaceRoom } from "@/realtime/utils/rooms";

import * as chatService from "@/modules/workspace-chat/services/workspace-chat.service";

export function registerWorkspaceHandlers(socket: AppSocket): void {
  socket.on("workspace:join", async (payload, ack) => {
    if (typeof ack != "function") return;

    try {
      const validation = workspaceChatParamsSchema.safeParse(payload);
      if (!validation.success) {
        return ack({
          success: false,
          error: {
            code: "INVALID_WORKSPACE_ID",
            message: "Invalid workspace ID",
          },
        });
      }
      const { workspaceId } = validation.data;
      const { userId } = socket.data;

      const allowed = await chatService.canAccessWorkspaceChat(
        workspaceId,
        userId,
      );
      if (!allowed) {
        return ack({
          success: false,
          error: {
            code: "WORKSPACE_ACCESS_DENIED",
            message: "Workspace access denied",
          },
        });
      }
      if (!socket.connected || socket.data.expiresAt <= Date.now()) {
        return;
      }
      const room = workspaceRoom(workspaceId);

      await socket.join(room);

      // Recheck membership after joining to handle
      // concurrent workspace membership removal.
      const stillAllowed = await chatService.canAccessWorkspaceChat(
        workspaceId,
        userId,
      );

      if (!stillAllowed) {
        await socket.leave(room);

        return ack({
          success: false,
          error: {
            code: "WORKSPACE_ACCESS_DENIED",
            message: "Workspace access denied",
          },
        });
      }

      console.log(`[Socket.IO] User ${userId} joined ${room}`);

      ack({
        success: true,
      });
    } catch (error) {
      console.error("[Socket.IO] Workspace join failed", error);

      // Fail closed if authorization or joining fails.
      const validation = workspaceChatParamsSchema.safeParse(payload);

      if (validation.success) {
        await socket.leave(workspaceRoom(validation.data.workspaceId));
      }

      ack({
        success: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "Failed to join workspace",
        },
      });
    }
  });
  socket.on("workspace:leave", async (payload, ack) => {
    if (typeof ack !== "function") return;

    if (typeof ack != "function") return;

    try {
      const validation = workspaceChatParamsSchema.safeParse(payload);
      if (!validation.success) {
        return ack({
          success: false,
          error: {
            code: "INVALID_WORKSPACE_ID",
            message: "Invalid workspace ID",
          },
        });
      }
      const { workspaceId } = validation.data;
      await socket.leave(workspaceRoom(workspaceId));

      ack({ success: true });
    } catch (error) {
      console.error("[Socket.IO] Workspace leave failed", error);
      ack({
        success: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "Failed to leave workspace",
        },
      });
    }
  });
}
