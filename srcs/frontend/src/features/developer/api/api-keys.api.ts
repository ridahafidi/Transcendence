import axios from 'axios'
import { api } from '@/lib/api'
import type {
  ApiKeyItem,
  CreateApiKeyResponse,
  PublicApiRequestOptions,
  PublicApiTestResult,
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

  async executePublicRequest({
    apiKey,
    method,
    path,
    params,
    body,
  }: PublicApiRequestOptions): Promise<PublicApiTestResult> {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`
    const fullPath = `/api/public/v1${normalizedPath}`

    const response = await axios.request({
      url: fullPath,
      method,
      params,
      data: body,
      headers: {
        'X-API-Key': apiKey.trim(),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      validateStatus: () => true,
      timeout: 10000,
    })

    const queryString = params
      ? new URLSearchParams(
          Object.entries(params).map(([key, value]) => [key, String(value)]),
        ).toString()
      : ''

    return {
      method,
      url: queryString ? `${fullPath}?${queryString}` : fullPath,
      status: response.status,
      data: response.status === 204 ? null : response.data,
      rateLimit: response.headers['ratelimit-limit']
        ? String(response.headers['ratelimit-limit'])
        : undefined,
      rateLimitRemaining: response.headers['ratelimit-remaining']
        ? String(response.headers['ratelimit-remaining'])
        : undefined,
    }
  },

  testPublicMe(plaintextKey: string): Promise<PublicApiTestResult> {
    return this.executePublicRequest({
      apiKey: plaintextKey,
      method: 'GET',
      path: '/me',
    })
  },

  publicGetWorkspaces(
    plaintextKey: string,
    params: { page?: number; limit?: number } = {},
  ): Promise<PublicApiTestResult> {
    const query: Record<string, string | number> = {}
    if (params.page !== undefined) query.page = params.page
    if (params.limit !== undefined) query.limit = params.limit
    return this.executePublicRequest({
      apiKey: plaintextKey,
      method: 'GET',
      path: '/workspaces',
      params: Object.keys(query).length ? query : undefined,
    })
  },

  publicGetTasks(plaintextKey: string, workspaceId: string): Promise<PublicApiTestResult> {
    return this.executePublicRequest({
      apiKey: plaintextKey,
      method: 'GET',
      path: '/tasks',
      params: { workspaceId: workspaceId.trim() },
    })
  },

  publicCreateTask(plaintextKey: string, body: Record<string, unknown>): Promise<PublicApiTestResult> {
    return this.executePublicRequest({
      apiKey: plaintextKey,
      method: 'POST',
      path: '/tasks',
      body,
    })
  },

  publicGetTask(plaintextKey: string, taskId: string): Promise<PublicApiTestResult> {
    return this.executePublicRequest({
      apiKey: plaintextKey,
      method: 'GET',
      path: `/tasks/${encodeURIComponent(taskId.trim())}`,
    })
  },

  publicUpdateTask(
    plaintextKey: string,
    taskId: string,
    body: Record<string, unknown>,
  ): Promise<PublicApiTestResult> {
    return this.executePublicRequest({
      apiKey: plaintextKey,
      method: 'PUT',
      path: `/tasks/${encodeURIComponent(taskId.trim())}`,
      body,
    })
  },

  publicDeleteTask(plaintextKey: string, taskId: string): Promise<PublicApiTestResult> {
    return this.executePublicRequest({
      apiKey: plaintextKey,
      method: 'DELETE',
      path: `/tasks/${encodeURIComponent(taskId.trim())}`,
    })
  },
}
