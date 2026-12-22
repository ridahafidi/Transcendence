import axios from 'axios'
import { api } from '@/lib/api'
import type {
  FriendRequestItem,
  FriendshipRecord,
  FriendshipStatus,
  FriendUser,
  SendFriendRequestResult,
  UserLookupProfile,
} from '../types/friendships.types'

interface RawFriendshipUser {
  id: string | number
  username: string
  display_name?: string | null
  displayName?: string | null
  avatar_file_id?: string | null
  avatarFileId?: string | null
  badge_color?: string | null
  badgeColor?: string | null
  friendship_id?: string | number | null
  friendshipId?: string | number | null
}

interface RawFriendshipRecord {
  id: string | number
  requester_id?: string | number
  requesterId?: string | number
  adresse_id?: string | number
  addresseeId?: string | number
  status: FriendshipStatus
  created_at?: string
  createdAt?: string
  updated_at?: string
  updatedAt?: string
}

function normalizeFriendUser(raw: RawFriendshipUser): FriendUser {
  const rawFriendshipId = raw.friendship_id ?? raw.friendshipId ?? null
  return {
    id: String(raw.id),
    username: raw.username,
    displayName: raw.display_name ?? raw.displayName ?? null,
    avatarFileId: raw.avatar_file_id ?? raw.avatarFileId ?? null,
    badgeColor: raw.badge_color ?? raw.badgeColor ?? null,
    friendshipId: rawFriendshipId !== null ? String(rawFriendshipId) : null,
  }
}

function normalizeFriendRequest(raw: RawFriendshipUser): FriendRequestItem {
  const user = normalizeFriendUser(raw)
  return {
    ...user,
    friendshipId: user.friendshipId ?? '',
  }
}

function normalizeFriendshipRecord(raw: RawFriendshipRecord): FriendshipRecord {
  return {
    id: String(raw.id),
    requesterId: String(raw.requester_id ?? raw.requesterId ?? ''),
    addresseeId: String(raw.adresse_id ?? raw.addresseeId ?? ''),
    status: raw.status,
    createdAt: raw.created_at ?? raw.createdAt,
    updatedAt: raw.updated_at ?? raw.updatedAt,
  }
}

export const friendshipsApi = {
  async getFriends(signal?: AbortSignal): Promise<FriendUser[]> {
    const { data } = await api.get<{ friends?: RawFriendshipUser[] }>(
      '/friendships/friends',
      { signal },
    )
    const list = Array.isArray(data?.friends) ? data.friends : []
    return list.map(normalizeFriendUser)
  },

  async getIncomingRequests(signal?: AbortSignal): Promise<FriendRequestItem[]> {
    const { data } = await api.get<{ incomingRequests?: RawFriendshipUser[] }>(
      '/friendships/requests/incoming',
      { signal },
    )
    const list = Array.isArray(data?.incomingRequests) ? data.incomingRequests : []
    return list.map(normalizeFriendRequest)
  },

  async getOutgoingRequests(signal?: AbortSignal): Promise<FriendRequestItem[]> {
    const { data } = await api.get<{ outgoingRequests?: RawFriendshipUser[] }>(
      '/friendships/requests/outgoing',
      { signal },
    )
    const list = Array.isArray(data?.outgoingRequests) ? data.outgoingRequests : []
    return list.map(normalizeFriendRequest)
  },

  async sendFriendRequest(receiverId: string): Promise<SendFriendRequestResult> {
    const { data } = await api.post<{
      message: string
      friendship: RawFriendshipRecord
    }>('/friendships', { receiverId: String(receiverId) })
    const friendship = normalizeFriendshipRecord(data.friendship)
    return {
      message: data.message,
      friendship,
      autoAccepted: friendship.status === 'ACCEPTED',
    }
  },

  async acceptFriendRequest(
    friendshipId: string,
  ): Promise<{ message: string; friendship: FriendshipRecord }> {
    const { data } = await api.patch<{
      message: string
      friendship: RawFriendshipRecord
    }>('/friendships/accept', { friendshipId: String(friendshipId) })
    return {
      message: data.message,
      friendship: normalizeFriendshipRecord(data.friendship),
    }
  },

  async rejectFriendRequest(friendshipId: string): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>('/friendships/reject', {
      data: { friendshipId: String(friendshipId) },
    })
    return data
  },

  async cancelFriendRequest(friendshipId: string): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>('/friendships/cancel', {
      data: { friendshipId: String(friendshipId) },
    })
    return data
  },

  async removeFriend(friendshipId: string): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>('/friendships/remove', {
      data: { friendshipId: String(friendshipId) },
    })
    return data
  },

  async lookupUserByUsername(
    username: string,
    signal?: AbortSignal,
  ): Promise<UserLookupProfile | null> {
    try {
      const { data } = await api.get<UserLookupProfile>(
        `/users/${encodeURIComponent(username)}`,
        { signal },
      )
      return {
        ...data,
        id: String(data.id),
      }
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        return null
      }
      throw err
    }
  },
}
