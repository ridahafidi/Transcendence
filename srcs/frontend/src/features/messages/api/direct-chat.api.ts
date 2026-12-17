import { api } from '@/lib/api'
import type { ChatMessagePayload } from '@/lib/socket.types'
import type {
  DirectConversation,
  DirectMessage,
  DirectMessagesResponse,
} from '../types/direct-chat.types'

interface RawDataEnvelope<T> {
  data?: T
}

function unwrapData<T>(payload: T | RawDataEnvelope<T>): T {
  if (payload && typeof payload === 'object' && 'data' in payload && payload.data !== undefined) {
    return payload.data
  }
  return payload as T
}

export function normalizeDirectMessage(
  raw: DirectMessage | ChatMessagePayload,
  fallbackConversationId = '',
): DirectMessage {
  const sender = raw.sender ?? {
    id: String(('senderId' in raw ? raw.senderId : '') ?? ''),
    username: ('senderUsername' in raw ? raw.senderUsername : '') || 'unknown',
    displayName: 'senderDisplayName' in raw ? (raw.senderDisplayName ?? null) : null,
    badgeColor: ('senderBadgeColor' in raw ? raw.senderBadgeColor : undefined) || '#6366F1',
  }

  return {
    id: String(raw.id),
    conversationId: String(raw.conversationId ?? fallbackConversationId),
    content: raw.content,
    sender: {
      id: String(sender.id),
      username: sender.username,
      displayName: sender.displayName ?? null,
      badgeColor: sender.badgeColor || '#6366F1',
    },
    createdAt: raw.createdAt,
  }
}

function normalizeConversation(raw: DirectConversation): DirectConversation {
  return {
    id: String(raw.id),
    friend: {
      id: String(raw.friend.id),
      username: raw.friend.username,
      displayName: raw.friend.displayName ?? null,
      badgeColor: raw.friend.badgeColor || '#6366F1',
      avatarFileId: raw.friend.avatarFileId ?? null,
    },
    lastMessage: {
      id: String(raw.lastMessage.id),
      content: raw.lastMessage.content,
      senderId: String(raw.lastMessage.senderId),
      createdAt: raw.lastMessage.createdAt,
    },
  }
}

export const directChatApi = {
  async getConversations(signal?: AbortSignal): Promise<DirectConversation[]> {
    const { data } = await api.get<RawDataEnvelope<DirectConversation[]>>('/conversations', {
      signal,
    })
    const inner = unwrapData(data)
    const list = Array.isArray(inner) ? inner : []
    return list.map(normalizeConversation)
  },

  async getDirectMessages(
    friendId: string,
    params: { limit?: number; before?: string } = {},
    signal?: AbortSignal,
  ): Promise<DirectMessagesResponse> {
    const query: Record<string, string | number> = {}
    if (params.limit !== undefined) query.limit = params.limit
    if (params.before) query.before = params.before

    const { data } = await api.get<RawDataEnvelope<DirectMessagesResponse>>(
      `/conversations/direct/${encodeURIComponent(friendId)}/messages`,
      { params: query, signal },
    )
    const inner = unwrapData(data)
    const conversationId = inner?.conversationId ? String(inner.conversationId) : null
    const rawMessages = Array.isArray(inner?.messages) ? inner.messages : []
    const messages = rawMessages
      .map((msg) => normalizeDirectMessage(msg, conversationId ?? ''))
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())

    return {
      conversationId,
      messages,
      pagination: {
        hasMore: Boolean(inner?.pagination?.hasMore),
        nextCursor: inner?.pagination?.nextCursor ? String(inner.pagination.nextCursor) : null,
      },
    }
  },

  async sendDirectMessage(friendId: string, content: string): Promise<DirectMessage> {
    const { data } = await api.post<RawDataEnvelope<DirectMessage>>(
      `/conversations/direct/${encodeURIComponent(friendId)}/messages`,
      { content },
    )
    return normalizeDirectMessage(unwrapData(data))
  },
}
