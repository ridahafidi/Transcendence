import { api } from '@/lib/api'
import type { NotificationPayload } from '@/lib/socket.types'
import type {
  NotificationHistoryResponse,
  NotificationItem,
} from '../types/notifications.types.ts'

interface DataEnvelope<T> {
  data?: T
}

function unwrapData<T>(payload: T | DataEnvelope<T>): T {
  if (payload && typeof payload === 'object' && 'data' in payload && payload.data !== undefined) {
    return payload.data
  }
  return payload as T
}

export function normalizeNotification(
  raw: NotificationItem | NotificationPayload,
): NotificationItem {
  return {
    id: String(raw.id),
    userId: String(raw.userId ?? ''),
    type: raw.type,
    entityType: raw.entityType ?? null,
    entityId: raw.entityId !== null && raw.entityId !== undefined ? String(raw.entityId) : null,
    message: raw.message,
    isRead: Boolean(raw.isRead),
    createdAt: raw.createdAt,
  }
}

export const notificationsApi = {
  async getNotifications(
    params: { limit?: number; before?: string; unreadOnly?: boolean } = {},
    signal?: AbortSignal,
  ): Promise<NotificationHistoryResponse> {
    const query: Record<string, string | number> = {}
    if (params.limit !== undefined) query.limit = params.limit
    if (params.before) query.before = params.before
    if (params.unreadOnly !== undefined) query.unreadOnly = String(params.unreadOnly)

    const { data } = await api.get<DataEnvelope<NotificationHistoryResponse>>('/notifications', {
      params: query,
      signal,
    })
    const inner = unwrapData(data)
    const list = Array.isArray(inner?.notifications) ? inner.notifications : []

    return {
      notifications: list.map(normalizeNotification),
      pagination: {
        hasMore: Boolean(inner?.pagination?.hasMore),
        nextCursor: inner?.pagination?.nextCursor ? String(inner.pagination.nextCursor) : null,
      },
    }
  },

  async getUnreadCount(signal?: AbortSignal): Promise<number> {
    const { data } = await api.get<DataEnvelope<{ unreadCount: number }>>(
      '/notifications/unread-count',
      { signal },
    )
    return Number(unwrapData(data)?.unreadCount ?? 0)
  },

  async markAsRead(notificationId: string): Promise<{ id: string; isRead: boolean }> {
    const { data } = await api.patch<DataEnvelope<{ id: string; isRead: boolean }>>(
      `/notifications/${encodeURIComponent(notificationId)}/read`,
    )
    const inner = unwrapData(data)
    return { id: String(inner.id), isRead: Boolean(inner.isRead) }
  },

  async markAllAsRead(): Promise<{ updatedCount: number }> {
    const { data } = await api.patch<DataEnvelope<{ updatedCount: number }>>(
      '/notifications/read-all',
    )
    return { updatedCount: Number(unwrapData(data)?.updatedCount ?? 0) }
  },

  async deleteNotification(notificationId: string): Promise<void> {
    await api.delete(`/notifications/${encodeURIComponent(notificationId)}`)
  },
}
