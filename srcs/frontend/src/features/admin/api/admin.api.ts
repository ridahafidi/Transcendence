import { api } from '@/lib/api'
import type {
  AdminGlobalRole,
  AdminUserRecord,
  AdminUsersListResponse,
  CreateAdminUserPayload,
  UpdateAdminUserPayload,
} from '../types/admin.types'

interface RawAdminUser {
  id: string | number
  username: string
  email: string
  display_name?: string | null
  displayName?: string | null
  is_active?: boolean
  isActive?: boolean
  global_role?: string
  globalRole?: string
  created_at?: string
  createdAt?: string
  updated_at?: string
  updatedAt?: string
}

function normalizeRole(role?: string): AdminGlobalRole {
  return role?.toUpperCase() === 'ADMIN' ? 'ADMIN' : 'USER'
}

function normalizeAdminUser(raw: RawAdminUser): AdminUserRecord {
  const createdAt = raw.created_at ?? raw.createdAt ?? ''
  return {
    id: String(raw.id),
    username: raw.username,
    email: raw.email,
    displayName: raw.display_name ?? raw.displayName ?? null,
    isActive: raw.is_active ?? raw.isActive ?? true,
    globalRole: normalizeRole(raw.global_role ?? raw.globalRole),
    createdAt,
    updatedAt: raw.updated_at ?? raw.updatedAt ?? createdAt,
  }
}

export const adminApi = {
  async listUsers(
    params: { page?: number; limit?: number } = {},
    signal?: AbortSignal,
  ): Promise<AdminUsersListResponse> {
    const page = params.page ?? 1
    const limit = params.limit ?? 20
    const { data } = await api.get<{
      message?: string
      users?: RawAdminUser[]
      total?: number
    }>('/admin/users', {
      params: { page, limit },
      signal,
    })

    const rawUsers = Array.isArray(data?.users) ? data.users : []
    return {
      users: rawUsers.map(normalizeAdminUser),
      total: Number(data?.total ?? rawUsers.length),
      page,
      limit,
    }
  },

  async getUserById(userId: string, signal?: AbortSignal): Promise<AdminUserRecord> {
    const { data } = await api.get<{ message?: string; user?: RawAdminUser } | RawAdminUser>(
      `/admin/users/${encodeURIComponent(userId)}`,
      { signal },
    )
    const raw = data && typeof data === 'object' && 'user' in data && data.user ? data.user : data
    return normalizeAdminUser(raw as RawAdminUser)
  },

  async createUser(
    payload: CreateAdminUserPayload,
  ): Promise<{ message: string; user: AdminUserRecord }> {
    const { data } = await api.post<{ message: string; user: RawAdminUser }>(
      '/admin/users',
      payload,
    )
    return {
      message: data.message,
      user: normalizeAdminUser(data.user),
    }
  },

  async updateUser(
    userId: string,
    payload: UpdateAdminUserPayload,
  ): Promise<{ message: string; user: AdminUserRecord }> {
    const { data } = await api.patch<{ message: string; user: RawAdminUser }>(
      `/admin/users/${encodeURIComponent(userId)}`,
      payload,
    )
    return {
      message: data.message,
      user: normalizeAdminUser(data.user),
    }
  },

  async updateUserRole(userId: string, globalRole: AdminGlobalRole): Promise<AdminUserRecord> {
    const { data } = await api.patch<{ user: RawAdminUser }>(
      `/admin/users/${encodeURIComponent(userId)}/role`,
      { globalRole },
    )
    return normalizeAdminUser(data.user)
  },

  async deactivateUser(userId: string): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>(
      `/admin/users/${encodeURIComponent(userId)}`,
    )
    return data
  },

  async enableUser(
    userId: string,
  ): Promise<{ message: string; user: AdminUserRecord }> {
    const { data } = await api.patch<{ message: string; user: RawAdminUser }>(
      `/admin/users/${encodeURIComponent(userId)}/enable`,
    )
    return {
      message: data.message,
      user: normalizeAdminUser(data.user),
    }
  },
}
