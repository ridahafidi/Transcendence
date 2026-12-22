import { api } from '@/lib/api'
import type { AuthUser } from '@/features/auth/types/auth.types'

export interface PublicUserProfile {
  id: string
  username: string
  displayName: string | null
  globalRole: string
  createdAt: string
  badgeColor: string
  bio: string | null
  avatarFileId: string | null
}

export interface ProfileUpdatePayload {
  username?: string
  displayName?: string | null
  bio?: string | null
}

export interface EmailUpdatePayload {
  currentPassword: string
  newEmail: string
}

export interface PasswordUpdatePayload {
  currentPassword: string
  newPassword: string
}

export interface UploadedAvatarRecord {
  id: string
  owner_id: string
  original_name: string
  stored_name: string
  mime_type: string
  size_bytes: string
  storage_path: string
  created_at: string
}

export interface AvatarUploadResponse {
  message: string
  avatar: UploadedAvatarRecord | null
}

export function getAvatarUrl(avatarFileId?: string | null): string | undefined {
  if (!avatarFileId) return undefined
  return `/api/v1/me/avatar?v=${encodeURIComponent(avatarFileId)}`
}

export function getUserAvatarUrl(
  username?: string | null,
  avatarFileId?: string | null,
): string | undefined {
  if (!username || !avatarFileId) return undefined
  return `/api/v1/users/${encodeURIComponent(username)}/avatar?v=${encodeURIComponent(avatarFileId)}`
}

export function getAvatarByUsernameUrl(
  username?: string | null,
  version?: string | null,
): string | undefined {
  if (!username) return undefined
  const base = `/api/v1/users/${encodeURIComponent(username)}/avatar`
  return version ? `${base}?v=${encodeURIComponent(version)}` : base
}

export const profileApi = {
  async getMe(): Promise<AuthUser> {
    const { data } = await api.get<AuthUser>('/me')
    return data
  },

  async getUserByUsername(
    username: string,
    signal?: AbortSignal,
  ): Promise<PublicUserProfile> {
    const { data } = await api.get<PublicUserProfile>(
      `/users/${encodeURIComponent(username)}`,
      { signal },
    )
    return data
  },

  async updateProfile(payload: ProfileUpdatePayload): Promise<AuthUser> {
    const { data } = await api.patch<AuthUser>('/me', payload)
    return data
  },

  async updateEmail(payload: EmailUpdatePayload): Promise<{ message: string }> {
    const { data } = await api.patch<{ message: string }>('/me/email', payload)
    return data
  },

  async updatePassword(payload: PasswordUpdatePayload): Promise<{ message: string }> {
    const { data } = await api.patch<{ message: string }>('/me/password', payload)
    return data
  },

  async uploadAvatar(file: File): Promise<AvatarUploadResponse> {
    const formData = new FormData()
    formData.append('avatar', file, file.name)

    const { data } = await api.post<AvatarUploadResponse>('/me/avatar', formData, {
      headers: { 'Content-Type': undefined },
    })
    return data
  },

  async getAvatar(): Promise<Blob> {
    const { data } = await api.get<Blob>('/me/avatar', {
      responseType: 'blob',
    })
    return data
  },

  async getUserAvatar(username: string, signal?: AbortSignal): Promise<Blob> {
    const { data } = await api.get<Blob>(
      `/users/${encodeURIComponent(username)}/avatar`,
      {
        responseType: 'blob',
        signal,
      },
    )
    return data
  },

  async deleteAvatar(): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>('/me/avatar')
    return data
  },
}
