import { api } from '@/lib/api'
import type {
  EmailUpdateInput,
  ProfileUpdateInput,
  passwordUpdateInput,
} from '@repo/shared'
import type { AuthUser } from '@/features/auth/types/auth.types'

export const profileApi = {
  async getMe(): Promise<AuthUser> {
    const { data } = await api.get<AuthUser>('/me')
    return data
  },

  async updateProfile(payload: ProfileUpdateInput): Promise<AuthUser> {
    const { data } = await api.patch<AuthUser>('/me', payload)
    return data
  },

  async updateEmail(payload: EmailUpdateInput): Promise<{ message: string }> {
    const { data } = await api.patch<{ message: string }>('/me/email', payload)
    return data
  },

  async updatePassword(payload: passwordUpdateInput): Promise<{ message: string }> {
    const { data } = await api.patch<{ message: string }>('/me/password', payload)
    return data
  },
}