import type { Server as HTTPServer } from "node:http";
import { Server } from "socket.io";

import type { AppSocketServer } from "./socket.types";

import {
  socketAuthenticate,
} from "./middlewares/socket-auth.middleware";

import {
  registerWorkspaceHandlers,
} from "./handlers/workspace.handler";

import {
  registerPresenceHandlers,
} from "./handlers/presence.handler";

import {
  registerAssistantHandlers,
} from "./handlers/assistant.handler";

import {
  emitPresenceUpdate,
} from "./emitters/presence.emitter";

import { userRoom } from "./utils/rooms";
import { isUserOnline } from "./utils/presence";
import { invalidatePresenceDashboard } from "./emitters/dashboard.emitter";

let io: AppSocketServer | undefined;

const TOKEN_REFRESH_MARGIN_MS = 60_000;

export function initializeSocket(
  httpServer: HTTPServer,
): AppSocketServer {
  if (io) {
    throw new Error("Socket.IO is already initialized");
  }

  const allowedOrigin = process.env.APP_URL;

  if (!allowedOrigin) {
    throw new Error("APP_URL is not configured");
  }

  const server: AppSocketServer = new Server(
    httpServer,
    {
      cors: {
        origin: allowedOrigin,
        credentials: true,
      },

      allowRequest: (req, callback) => {
        const { origin } = req.headers;
        callback(null, origin === undefined || origin === allowedOrigin);
      },
    },
  );

  io = server;

  server.use(socketAuthenticate);

  server.on("connection", (socket) => {
    const { userId, expiresAt } = socket.data;

    // 1. Check the user's status before joining.

    const wasOnline = isUserOnline(server, userId);

    // 2. Join the user's personal room.

    socket.join(userRoom(userId));

    // 3. Register existing and new handlers.

    registerWorkspaceHandlers(socket);
    registerPresenceHandlers(server, socket);
    registerAssistantHandlers(socket);

    // 4. Broadcast only the offline -> online transition.

    if (!wasOnline) {
      void emitPresenceUpdate(server, userId, true);
      void invalidatePresenceDashboard(userId);
    }

    console.log(
      `[Socket.IO] User ${userId} connected: ${socket.id}`,
    );

    // 5. Preserve JWT expiration handling.

    const expirationTimer = setTimeout(
      () => socket.disconnect(true),
      Math.max(0, expiresAt - TOKEN_REFRESH_MARGIN_MS - Date.now()),
    );

    // 6. Handle disconnection.

    socket.on("disconnect", (reason) => {
      clearTimeout(expirationTimer);

      console.log(
        `[Socket.IO] User ${userId} disconnected: ${reason}`,
      );

      // Socket.IO has already removed this socket
      // from all its rooms.

      if (!isUserOnline(server, userId)) {
        void emitPresenceUpdate(server, userId, false);
        void invalidatePresenceDashboard(userId);
      }
    });
  });

  return server;
}

export function getIO(): AppSocketServer {
  if (!io) {
    throw new Error(
      "Socket.IO has not been initialized",
    );
  }

  return io;
}
