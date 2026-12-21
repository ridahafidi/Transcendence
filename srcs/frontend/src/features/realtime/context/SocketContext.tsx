import { useEffect, useRef, useState, type ReactNode } from 'react'
import { socket } from '@/lib/socket'
import { refreshSession } from '@/lib/api'
import { useAuth } from '@/features/auth/context/useAuth'
import { SocketContext, type SocketStatus } from './useSocket'

export function SocketProvider({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth()
  const userId = user?.id ?? null
  const [connectionState, setConnectionState] = useState<{
    userId: string
    status: SocketStatus
  } | null>(null)
  const isRefreshingRef = useRef(false)

  const status: SocketStatus =
    isLoading || userId === null
      ? 'disconnected'
      : connectionState?.userId === userId
        ? connectionState.status
        : 'connecting'

  useEffect(() => {
    if (isLoading) return
    if (userId === null) {
      if (socket.connected) {
        socket.disconnect()
      }
      return
    }

    const activeUserId = userId
    let cancelled = false

    function updateStatus(nextStatus: SocketStatus) {
      if (!cancelled) {
        setConnectionState({ userId: activeUserId, status: nextStatus })
      }
    }

    async function refreshAndReconnect() {
      if (isRefreshingRef.current || cancelled) return
      isRefreshingRef.current = true
      updateStatus('reconnecting')
      try {
        await refreshSession()
        if (!cancelled) {
          socket.connect()
        }
      } catch {
        updateStatus('disconnected')
      } finally {
        isRefreshingRef.current = false
      }
    }

    function handleConnect() {
      updateStatus('connected')
    }

    function handleDisconnect(reason: string) {
      if (reason === 'io client disconnect') {
        updateStatus('disconnected')
        return
      }
      if (reason === 'io server disconnect') {
        void refreshAndReconnect()
        return
      }
      updateStatus('reconnecting')
    }

    function handleConnectError(err: Error) {
      if (err.message === 'UNAUTHORIZED') {
        void refreshAndReconnect()
        return
      }
      updateStatus('reconnecting')
    }

    socket.on('connect', handleConnect)
    socket.on('disconnect', handleDisconnect)
    socket.on('connect_error', handleConnectError)

    if (socket.connected) {
      socket.disconnect()
    }
    socket.connect()

    return () => {
      cancelled = true
      socket.off('connect', handleConnect)
      socket.off('disconnect', handleDisconnect)
      socket.off('connect_error', handleConnectError)
      socket.disconnect()
    }
  }, [userId, isLoading])

  return (
    <SocketContext.Provider
      value={{
        socket,
        status,
        isConnected: status === 'connected',
      }}
    >
      {children}
    </SocketContext.Provider>
  )
}
