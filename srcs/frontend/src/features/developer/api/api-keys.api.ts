import axios from 'axios'
import { api } from '@/lib/api'
import type {
  ApiKeyItem,
  CreateApiKeyResponse,
  PublicApiTestResult,
  PublicUserMeResponse,
} from '../types/api-keys.types'

interface RawApiKeyItem {
  id: string | number
  name: string
  last_used_at?: string | null
  lastUsedAt?: string | null
  rate_limit_per_min?: number
  rateLimitPerMin?: number
  revoked_at?: string | null
  revokedAt?: string | null
  created_at?: string
  createdAt?: string
}

function normalizeApiKey(raw: RawApiKeyItem): ApiKeyItem {
  return {
    id: String(raw.id),
    name: raw.name,
    lastUsedAt: raw.last_used_at ?? raw.lastUsedAt ?? null,
    rateLimitPerMin: Number(raw.rate_limit_per_min ?? raw.rateLimitPerMin ?? 60),
    revokedAt: raw.revoked_at ?? raw.revokedAt ?? null,
    createdAt: raw.created_at ?? raw.createdAt ?? '',
  }
}

export const apiKeysApi = {
  async listApiKeys(signal?: AbortSignal): Promise<ApiKeyItem[]> {
    const { data } = await api.get<{ message?: string; apiKeys?: RawApiKeyItem[] }>(
      '/api-keys',
      { signal },
    )
    const list = Array.isArray(data?.apiKeys) ? data.apiKeys : []
    return list.map(normalizeApiKey)
  },

  async createApiKey(name: string): Promise<CreateApiKeyResponse> {
    const { data } = await api.post<CreateApiKeyResponse>('/api-keys', { name })
    return data
  },

  async revokeApiKey(apiKeyId: string): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>(
      `/api-keys/${encodeURIComponent(apiKeyId)}`,
    )
    return data
  },

  async testPublicMe(plaintextKey: string): Promise<PublicApiTestResult> {
    const response = await axios.get<PublicUserMeResponse>('/api/public/v1/me', {
      headers: { 'X-API-Key': plaintextKey.trim() },
      validateStatus: () => true,
      timeout: 10000,
    })

    return {
      status: response.status,
      data: response.data,
      rateLimit: response.headers['ratelimit-limit']
        ? String(response.headers['ratelimit-limit'])
        : undefined,
      rateLimitRemaining: response.headers['ratelimit-remaining']
        ? String(response.headers['ratelimit-remaining'])
        : undefined,
    }
  },
}
