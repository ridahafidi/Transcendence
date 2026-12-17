import type {
  AppSocketServer,
  PresenceUpdate,
} from "@/realtime/socket.types";

import { userRoom } from "@/realtime/utils/rooms";
import { isUserOnline } from "@/realtime/utils/presence";

import {
  findAcceptedFriendIds,
} from "@/modules/friendships/repositories/friendship.repository";

export async function emitPresenceUpdate(
  io: AppSocketServer,
  userId: string,
  expectedOnline: boolean,
){
  try {
    const friendIds =
      await findAcceptedFriendIds(userId);

    // The user's status might have changed while
    // we were waiting for PostgreSQL.
    const currentlyOnline = isUserOnline(io, userId);

    if (currentlyOnline !== expectedOnline) {
      return;
    }

    if (friendIds.length === 0) {
      return;
    }

    const rooms = friendIds.map((id) => userRoom(id));

    const payload: PresenceUpdate = {
      userId,
      isOnline: currentlyOnline,
    };

    io.to(rooms).emit("presence:update", payload);
  } catch (error) {
    console.error(
      "[Socket.IO] Failed to broadcast presence",
      error,
    );
  }
}