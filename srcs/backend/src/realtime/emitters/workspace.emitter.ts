import { getIO } from "@/realtime/socket";
import { workspaceRoom } from "@/realtime/utils/rooms";
import { userRoom } from "@/realtime/utils/rooms";
import type { WorkspaceMessage } from "@/modules/workspace-chat/types/workspace-chat.types";

export function emitWorkspaceMessage(message: WorkspaceMessage): void {
  // broadcast the new message, so the frontend can handle this event by printing the message to the users
  getIO().to(workspaceRoom(message.workspaceId)).emit("message:new", message);
}
export function revokeWorkspaceAccess(
  workspaceId: string,
  userId: string,
): void {
  const io = getIO();

  io.in(userRoom(userId)).socketsLeave(workspaceRoom(workspaceId));

  io.to(userRoom(userId)).emit("workspace:access_revoked", {
    workspaceId,
  });
}
export function revokeDeletedWorkspace(
  workspaceId: string,
): void {
  const io = getIO();
  const room = workspaceRoom(workspaceId);

  io.to(room).emit("workspace:access_revoked", {
    workspaceId,
  });

  io.in(room).socketsLeave(room);
}