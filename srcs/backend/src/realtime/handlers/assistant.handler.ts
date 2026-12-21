import { parseCookie } from "cookie";

import type { AppSocket } from "@/realtime/socket.types";

import { getMemberRole } from "@/modules/workspace/repositories/members.repository";
import { askAssistant, AssistantRateLimitError } from "@/modules/assistant/assistant.service";

const MAX_MESSAGE_LENGTH = 4000;

// One in-flight request per user (not per socket), so several tabs
// cannot multiply Gemini calls.
const busyUsers = new Set<string>();

interface AssistantMessage {
  id: string;
  text: string;
  workspaceId: string | null;
}

function parseMessage(payload: unknown): AssistantMessage | null {
  if (typeof payload !== "object" || payload === null) return null;
  const { id, text, workspaceId } = payload as Record<string, unknown>;

  if (typeof id !== "string" || id.length === 0 || id.length > 100) return null;
  if (typeof text !== "string") return null;

  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_MESSAGE_LENGTH) return null;

  if (workspaceId !== undefined && workspaceId !== null) {
    if (typeof workspaceId !== "string" || !/^\d{1,18}$/.test(workspaceId)) {
      return null;
    }
  }

  return {
    id,
    text: trimmed,
    workspaceId: typeof workspaceId === "string" ? workspaceId : null,
  };
}

export function registerAssistantHandlers(socket: AppSocket): void {
  socket.on("assistant:message", async (payload: unknown) => {
    const { userId, expiresAt } = socket.data;

    if (!socket.connected || expiresAt <= Date.now()) return;

    const request = parseMessage(payload);
    if (!request) {
      socket.emit("assistant:error", { id: null, message: "Invalid message." });
      return;
    }

    if (busyUsers.has(userId)) {
      socket.emit("assistant:error", {
        id: request.id,
        message: "Please wait for the previous answer.",
      });
      return;
    }

    busyUsers.add(userId);
    try {
      if (request.workspaceId !== null) {
        const role = await getMemberRole(request.workspaceId, userId);
        if (!role) {
          socket.emit("assistant:error", {
            id: request.id,
            message: "You are not a member of this workspace.",
          });
          return;
        }
      }

      // The access token is not stored on socket.data; read it from the
      // handshake cookie that socketAuthenticate already verified.
      const accessToken = parseCookie(
        socket.handshake.headers.cookie ?? "",
      ).access_token;

      if (!accessToken) {
        socket.emit("assistant:error", {
          id: request.id,
          message: "Session expired. Please try again.",
        });
        return;
      }

      const result = await askAssistant({
        userId,
        workspaceId: request.workspaceId,
        message: request.text,
        accessToken,
        onDelta: (text) => {
          socket.emit("assistant:chunk", { id: request.id, text });
        },
      });

      socket.emit("assistant:reply", {
        id: request.id,
        text: result.reply,
        toolsUsed: result.toolsUsed,
      });
    } catch (error) {
      if (error instanceof AssistantRateLimitError) {
        socket.emit("assistant:error", {
          id: request.id,
          message: `Too many messages. Try again in ${error.retryAfterSeconds} s.`,
        });
        return;
      }

      console.error("[Socket.IO] Assistant request failed", error);

      socket.emit("assistant:error", {
        id: request.id,
        message: "The assistant could not answer. Please try again.",
      });
    } finally {
      busyUsers.delete(userId);
    }
  });
}
