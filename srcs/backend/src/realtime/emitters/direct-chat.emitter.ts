import { getIO } from "@/realtime/socket";
import { userRoom } from "@/realtime/utils/rooms";

import type {
  DirectMessage,
  DirectMessageEvent,
} from "@/modules/direct-chat/types/direct-chat.types";

export function emitDirectMessage(
  message: DirectMessage,
  recipientId: string,
): void {
  const payload: DirectMessageEvent = {
    message,
    recipientId,
  };

  getIO()
    .to(userRoom(message.sender.id))
    .to(userRoom(recipientId))
    .emit("direct:message:new", payload);
}