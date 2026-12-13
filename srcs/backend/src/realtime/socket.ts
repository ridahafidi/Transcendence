import type { Server as HTTPServer } from "node:http";
import { Server } from "socket.io";

import type { AppSocketServer } from "./socket.types";

import { socketAuthenticate } from "./middlewares/socket-auth.middleware";
import { registerWorkspaceHandlers } from "./handlers/workspace.handler";
import { userRoom } from "./utils/rooms";

let io: AppSocketServer | undefined;

export function initializeSocket(httpServer: HTTPServer): AppSocketServer {
  if (io) {
    throw new Error("Socket.IO is already initialized");
  }

  const allowedOrigin = process.env.APP_URL;

  if (!allowedOrigin) {
    throw new Error("APP_URL is not configured");
  }

  io = new Server(httpServer, {
    cors: {
      origin: allowedOrigin,
      credentials: true,
    },

    allowRequest: (req, callback) => {
      const allowed = req.headers.origin === allowedOrigin;
      // origin === undefined ||

      callback(null, allowed);
    },
  });

  io.use(socketAuthenticate);

  io.on("connection", (socket) => {
    const { userId, expiresAt } = socket.data;

    socket.join(userRoom(userId));

    registerWorkspaceHandlers(socket);

    console.log(`[Socket.IO] User ${userId} connected: ${socket.id}`);

    const expirationTimer = setTimeout(
      () => {
        socket.disconnect(true);
      },
      Math.max(0, expiresAt - Date.now()),
    );

    socket.on("disconnect", (reason) => {
      clearTimeout(expirationTimer);

      console.log(`[Socket.IO] User ${userId} disconnected: ${reason}`);
    });
  });

  return io;
}

export function getIO(): AppSocketServer {
  if (!io) {
    throw new Error("Socket.IO has not been initialized");
  }

  return io;
}
