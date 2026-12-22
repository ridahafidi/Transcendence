import { createContext, useContext } from 'react'
import type { AppClientSocket } from '@/lib/socket'

export type SocketStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting'

export interface SocketContextValue {
  socket: AppClientSocket
  status: SocketStatus
  isConnected: boolean
}

export const SocketContext = createContext<SocketContextValue | null>(null)

export function useSocket(): SocketContextValue {
  const ctx = useContext(SocketContext)
  if (!ctx) {
    throw new Error('useSocket must be used inside <SocketProvider>')
  }
  return ctx
}
