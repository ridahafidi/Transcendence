import type { AppSocketServer } from "@/realtime/socket.types";
import { userRoom } from "@/realtime/utils/rooms";

// sockets uses an in-memory adapter to store the rooms a socket belongs to, and the sockets it belongs to a room
// rooms: Map<Room, Set<SocketId>>;
// sids: Map<SocketId, Set<Room>>;
// to access it: io.sockets.adapter.rooms
export function getUserConnectionCount(
  io: AppSocketServer,
  userId: string,
): number {
  console.log(io.sockets.adapter.rooms);
  return io.sockets.adapter.rooms.get(userRoom(userId))?.size ?? 0;
}

export function isUserOnline(io: AppSocketServer, userId: string): boolean {
  return getUserConnectionCount(io, userId) > 0;
}
