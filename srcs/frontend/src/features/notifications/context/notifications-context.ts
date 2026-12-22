import { createContext } from 'react'
import type { NotificationItem } from '../types/notifications.types'

export interface NotificationsContextValue {
  notifications: NotificationItem[]
  unreadCount: number
  unreadOnly: boolean
  hasMore: boolean
  isLoading: boolean
  isLoadingMore: boolean
  error: string | null
  changeFilter: (nextUnreadOnly: boolean) => void
  loadMore: () => Promise<void>
  reload: () => Promise<void>
  markAsRead: (id: string) => Promise<void>
  markAllAsRead: () => Promise<void>
  deleteNotification: (id: string) => Promise<void>
}

export const NotificationsContext = createContext<NotificationsContextValue | null>(null)
