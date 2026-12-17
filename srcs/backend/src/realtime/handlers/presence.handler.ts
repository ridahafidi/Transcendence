import type { AppSocket, AppSocketServer } from "@/realtime/socket.types";

import { isUserOnline } from "@/realtime/utils/presence";

import { findAcceptedFriendIds } from "@/modules/friendships/repositories/friendship.repository";

export function registerPresenceHandlers(
  io: AppSocketServer,
  socket: AppSocket,
) {
  socket.on("presence:get", async (ack) => {
    if (typeof ack !== "function") return;

    try {
      const { userId, expiresAt } = socket.data;

      if (!socket.connected || expiresAt <= Date.now()) {
        return;
      }

      const friendIds = await findAcceptedFriendIds(userId);

      if (!socket.connected || expiresAt <= Date.now()) {
        return;
      }

      const onlineFriendIds = friendIds.filter((friendId) =>
        isUserOnline(io, friendId),
      );

      ack({
        success: true,
        data: {
          onlineFriendIds,
        },
      });
    } catch (error) {
      console.error("[Socket.IO] Failed to retrieve presence", error);

      ack({
        success: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "Failed to retrieve online friends",
        },
      });
    }
  });
}
