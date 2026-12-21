import type { Server, Socket } from "socket.io";

export interface SocketData {
  userId: string;
  expiresAt: number;
}

type Events = Record<string, (...args: unknown[]) => void>;

export type AppSocket = Socket<
  Events,
  Events,
  Events,
  SocketData
>;

export type AppSocketServer = Server<
  Events,
  Events,
  Events,
  SocketData
>;

export interface PresenceUpdate {
  userId: string;
  isOnline: boolean;
}

export interface PresenceSnapshot {
  onlineFriendIds: string[];
}
