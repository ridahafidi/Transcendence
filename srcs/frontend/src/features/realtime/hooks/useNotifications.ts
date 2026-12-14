import { useCallback, useEffect, useState } from 'react'
import { useSocket } from '@/features/realtime/context/useSocket'
import type { NotificationPayload } from '@/lib/socket.types'

export function useNotifications() {
  const { socket, isConnected } = useSocket()
  const [notifications, setNotifications] = useState<NotificationPayload[]>([])

  useEffect(() => {
    function handleNewNotification(item: NotificationPayload) {
      const normalized: NotificationPayload = {
        ...item,
        id: String(item.id),
      }
      setNotifications((current) =>
        current.some((n) => n.id === normalized.id) ? current : [normalized, ...current],
      )
    }

    function handleNotificationRead({ id, all }: { id?: string; all?: boolean }) {
      setNotifications((current) =>
        current.map((n) =>
          all || (id !== undefined && n.id === String(id)) ? { ...n, isRead: true } : n,
        ),
      )
    }

    socket.on('notification:new', handleNewNotification)
    socket.on('notification:read', handleNotificationRead)

    return () => {
      socket.off('notification:new', handleNewNotification)
      socket.off('notification:read', handleNotificationRead)
    }
  }, [socket])

  const markAsRead = useCallback((id: string) => {
    setNotifications((current) =>
      current.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
    )
  }, [])

  const markAllAsRead = useCallback(() => {
    setNotifications((current) => current.map((n) => ({ ...n, isRead: true })))
  }, [])

  const unreadCount = notifications.reduce((count, n) => count + (n.isRead ? 0 : 1), 0)

  return {
    notifications,
    unreadCount,
    isConnected,
    markAsRead,
    markAllAsRead,
  }
}
