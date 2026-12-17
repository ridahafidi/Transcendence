import { io, type Socket } from 'socket.io-client'
import type { ClientToServerEvents, ServerToClientEvents } from './socket.types'

export type AppClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>

export const socket: AppClientSocket = io({
  path: '/socket.io',
  transports: ['websocket'],
  autoConnect: false,
  withCredentials: true,
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 30000,
})
