import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { parseApiError } from '@/features/auth/api/auth.api'
import { useAuth } from '@/features/auth/context/useAuth'
import { useSocket } from '@/features/realtime/context/useSocket'
import type { NotificationPayload } from '@/lib/socket.types'
import {
  normalizeNotification,
  notificationsApi,
} from '../api/notifications.api'
import type { NotificationItem } from '../types/notifications.types'
import { NotificationsContext } from './notifications-context'

const PAGE_LIMIT = 20

interface NotificationsStore {
  key: string
  notifications: NotificationItem[]
  unreadCount: number
  hasMore: boolean
  nextCursor: string | null
  error: string | null
}

function upsertById(list: NotificationItem[], incoming: NotificationItem): NotificationItem[] {
  if (list.some((n) => n.id === incoming.id)) {
    return list.map((n) => (n.id === incoming.id ? incoming : n))
  }
  return [incoming, ...list]
}

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { socket } = useSocket()
  const userId = user?.id ?? null

  const [unreadOnly, setUnreadOnly] = useState(false)
  const [reloadNonce, setReloadNonce] = useState(0)
  const [store, setStore] = useState<NotificationsStore | null>(null)
  const [isLoadingMore, setIsLoadingMore] = useState(false)

  const storeKey = userId ? `${userId}:${unreadOnly ? 'unread' : 'all'}` : null
  const activeKeyRef = useRef<string | null>(storeKey)

  useEffect(() => {
    activeKeyRef.current = storeKey
  }, [storeKey])

  const refreshUnreadCount = useCallback(async () => {
    if (!userId) return
    try {
      const count = await notificationsApi.getUnreadCount()
      setStore((current) =>
        current && current.key === activeKeyRef.current
          ? { ...current, unreadCount: count }
          : current,
      )
    } catch {
      // Keep the last known unread count if the refresh request fails
    }
  }, [userId])

  const fetchInitial = useCallback(
    async (targetKey: string, filterUnread: boolean, signal?: AbortSignal) => {
      const [history, count] = await Promise.all([
        notificationsApi.getNotifications(
          { limit: PAGE_LIMIT, unreadOnly: filterUnread },
          signal,
        ),
        notificationsApi.getUnreadCount(signal),
      ])
      setStore({
        key: targetKey,
        notifications: history.notifications,
        unreadCount: count,
        hasMore: history.pagination.hasMore,
        nextCursor: history.pagination.nextCursor,
        error: null,
      })
    },
    [],
  )

  useEffect(() => {
    if (!storeKey) return

    const controller = new AbortController()
    let active = true

    Promise.all([
      notificationsApi.getNotifications(
        { limit: PAGE_LIMIT, unreadOnly },
        controller.signal,
      ),
      notificationsApi.getUnreadCount(controller.signal),
    ])
      .then(([history, count]) => {
        if (!active) return
        setStore({
          key: storeKey,
          notifications: history.notifications,
          unreadCount: count,
          hasMore: history.pagination.hasMore,
          nextCursor: history.pagination.nextCursor,
          error: null,
        })
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return
        setStore((current) => ({
          key: storeKey,
          notifications: current?.key === storeKey ? current.notifications : [],
          unreadCount: current?.key === storeKey ? current.unreadCount : 0,
          hasMore: current?.key === storeKey ? current.hasMore : false,
          nextCursor: current?.key === storeKey ? current.nextCursor : null,
          error: parseApiError(err).message,
        }))
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [storeKey, unreadOnly, reloadNonce])

  useEffect(() => {
    if (!storeKey) return

    function handleNew(raw: NotificationPayload) {
      const item = normalizeNotification(raw)
      setStore((current) => {
        if (!current || current.key !== storeKey) return current
        if (unreadOnly && item.isRead) return current
        return {
          ...current,
          notifications: upsertById(current.notifications, item),
        }
      })
      void refreshUnreadCount()
    }

    function handleRead({ id }: { id: string }) {
      const targetId = String(id)
      setStore((current) => {
        if (!current || current.key !== storeKey) return current
        return {
          ...current,
          notifications: unreadOnly
            ? current.notifications.filter((n) => n.id !== targetId)
            : current.notifications.map((n) =>
                n.id === targetId ? { ...n, isRead: true } : n,
              ),
        }
      })
      void refreshUnreadCount()
    }

    function handleReadAll() {
      setStore((current) => {
        if (!current || current.key !== storeKey) return current
        return {
          ...current,
          notifications: unreadOnly
            ? []
            : current.notifications.map((n) => ({ ...n, isRead: true })),
        }
      })
      void refreshUnreadCount()
    }

    function handleDeleted({ id }: { id: string }) {
      const targetId = String(id)
      setStore((current) => {
        if (!current || current.key !== storeKey) return current
        return {
          ...current,
          notifications: current.notifications.filter((n) => n.id !== targetId),
        }
      })
      void refreshUnreadCount()
    }

    function handleReconnect() {
      if (storeKey) {
        void fetchInitial(storeKey, unreadOnly).catch(() => undefined)
      }
    }

    socket.on('notification:new', handleNew)
    socket.on('notification:read', handleRead)
    socket.on('notification:read_all', handleReadAll)
    socket.on('notification:deleted', handleDeleted)
    socket.on('connect', handleReconnect)

    return () => {
      socket.off('notification:new', handleNew)
      socket.off('notification:read', handleRead)
      socket.off('notification:read_all', handleReadAll)
      socket.off('notification:deleted', handleDeleted)
      socket.off('connect', handleReconnect)
    }
  }, [socket, storeKey, unreadOnly, refreshUnreadCount, fetchInitial])

  const isCurrent = Boolean(storeKey && store?.key === storeKey)
  const notifications = isCurrent && store ? store.notifications : []
  const unreadCount = isCurrent && store ? store.unreadCount : 0
  const hasMore = isCurrent && store ? store.hasMore : false
  const nextCursor = isCurrent && store ? store.nextCursor : null
  const error = isCurrent && store ? store.error : null
  const isLoading = Boolean(storeKey && !isCurrent)

  const reload = useCallback(async () => {
    setReloadNonce((n) => n + 1)
  }, [])

  const changeFilter = useCallback((nextUnreadOnly: boolean) => {
    setUnreadOnly(nextUnreadOnly)
  }, [])

  const loadMore = useCallback(async () => {
    if (!storeKey || !hasMore || !nextCursor || isLoadingMore) return
    setIsLoadingMore(true)
    try {
      const history = await notificationsApi.getNotifications({
        limit: PAGE_LIMIT,
        before: nextCursor,
        unreadOnly,
      })
      setStore((current) => {
        if (!current || current.key !== storeKey) return current
        const seen = new Set(current.notifications.map((n) => n.id))
        const nextItems = history.notifications.filter((n) => !seen.has(n.id))
        return {
          ...current,
          notifications: [...current.notifications, ...nextItems],
          hasMore: history.pagination.hasMore,
          nextCursor: history.pagination.nextCursor,
          error: null,
        }
      })
    } catch (err) {
      setStore((current) =>
        current && current.key === storeKey
          ? { ...current, error: parseApiError(err).message }
          : current,
      )
    } finally {
      setIsLoadingMore(false)
    }
  }, [storeKey, hasMore, nextCursor, isLoadingMore, unreadOnly])

  const markAsRead = useCallback(
    async (id: string) => {
      if (!storeKey) return
      try {
        await notificationsApi.markAsRead(id)
        setStore((current) => {
          if (!current || current.key !== storeKey) return current
          return {
            ...current,
            notifications: unreadOnly
              ? current.notifications.filter((n) => n.id !== id)
              : current.notifications.map((n) =>
                  n.id === id ? { ...n, isRead: true } : n,
                ),
            error: null,
          }
        })
        await refreshUnreadCount()
      } catch (err) {
        setStore((current) =>
          current && current.key === storeKey
            ? { ...current, error: parseApiError(err).message }
            : current,
        )
      }
    },
    [storeKey, unreadOnly, refreshUnreadCount],
  )

  const markAllAsRead = useCallback(async () => {
    if (!storeKey) return
    try {
      await notificationsApi.markAllAsRead()
      setStore((current) => {
        if (!current || current.key !== storeKey) return current
        return {
          ...current,
          notifications: unreadOnly
            ? []
            : current.notifications.map((n) => ({ ...n, isRead: true })),
          error: null,
        }
      })
      await refreshUnreadCount()
    } catch (err) {
      setStore((current) =>
        current && current.key === storeKey
          ? { ...current, error: parseApiError(err).message }
          : current,
      )
    }
  }, [storeKey, unreadOnly, refreshUnreadCount])

  const deleteNotification = useCallback(
    async (id: string) => {
      if (!storeKey) return
      try {
        await notificationsApi.deleteNotification(id)
        setStore((current) => {
          if (!current || current.key !== storeKey) return current
          return {
            ...current,
            notifications: current.notifications.filter((n) => n.id !== id),
            error: null,
          }
        })
        await refreshUnreadCount()
      } catch (err) {
        setStore((current) =>
          current && current.key === storeKey
            ? { ...current, error: parseApiError(err).message }
            : current,
        )
      }
    },
    [storeKey, refreshUnreadCount],
  )

  return (
    <NotificationsContext.Provider
      value={{
        notifications,
        unreadCount,
        unreadOnly,
        hasMore,
        isLoading,
        isLoadingMore,
        error,
        changeFilter,
        loadMore,
        reload,
        markAsRead,
        markAllAsRead,
        deleteNotification,
      }}
    >
      {children}
    </NotificationsContext.Provider>
  )
}
