import type { Server, Socket } from "socket.io";

export interface SocketData {
  userId: string;
  expiresAt: number;
}

export interface ClientToServerEvents {}

export interface ServerToClientEvents {}

export interface InterServerEvents {}

export type AppSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

export type AppSocketServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;