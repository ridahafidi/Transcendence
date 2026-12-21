export type AdminGlobalRole = 'ADMIN' | 'USER'

export interface AdminUserRecord {
  id: string
  username: string
  email: string
  displayName: string | null
  isActive: boolean
  globalRole: AdminGlobalRole
  createdAt: string
  updatedAt: string
}

export interface AdminUsersListResponse {
  users: AdminUserRecord[]
  total: number
  page: number
  limit: number
}

export interface CreateAdminUserPayload {
  username: string
  email: string
  password: string
  globalRole?: AdminGlobalRole
}

export interface UpdateAdminUserPayload {
  username?: string
  email?: string
}
