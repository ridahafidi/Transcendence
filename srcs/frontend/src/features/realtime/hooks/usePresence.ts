import { useCallback, useEffect, useState } from 'react'
import { useSocket } from '@/features/realtime/context/useSocket'
import type { PresenceUpdatePayload } from '@/lib/socket.types'

export function usePresence() {
  const { socket, isConnected } = useSocket()
  const [onlineIds, setOnlineIds] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    let active = true

    function fetchPresence() {
      socket.emit('presence:get', (res) => {
        if (!active || !res?.success) return
        setOnlineIds(new Set(res.data.onlineFriendIds.map(String)))
      })
    }

    function handlePresenceUpdate(payload: PresenceUpdatePayload) {
      const targetId = String(payload.userId)
      setOnlineIds((current) => {
        const alreadyOnline = current.has(targetId)
        if (payload.isOnline === alreadyOnline) return current
        const next = new Set(current)
        if (payload.isOnline) {
          next.add(targetId)
        } else {
          next.delete(targetId)
        }
        return next
      })
    }

    if (socket.connected) {
      fetchPresence()
    }

    socket.on('connect', fetchPresence)
    socket.on('presence:update', handlePresenceUpdate)

    return () => {
      active = false
      socket.off('connect', fetchPresence)
      socket.off('presence:update', handlePresenceUpdate)
    }
  }, [socket])

  const isOnline = useCallback(
    (userId: string) => isConnected && onlineIds.has(String(userId)),
    [isConnected, onlineIds],
  )

  return {
    onlineFriendIds: onlineIds,
    isOnline,
    isConnected,
  }
}
