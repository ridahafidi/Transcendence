export interface ApiKeyItem {
  id: string
  name: string
  lastUsedAt: string | null
  rateLimitPerMin: number
  revokedAt: string | null
  createdAt: string
}

export interface CreateApiKeyResponse {
  message: string
  apiKey: string
}

export interface PublicUserMeResponse {
  id: string
  username: string
  displayName: string | null
  bio: string | null
  createdAt: string
}

export type PublicApiMethod = 'GET' | 'POST' | 'PUT' | 'DELETE'

export type PublicApiEndpointId =
  | 'me'
  | 'workspaces'
  | 'listTasks'
  | 'createTask'
  | 'getTask'
  | 'updateTask'
  | 'deleteTask'

export interface PublicApiRequestOptions {
  apiKey: string
  method: PublicApiMethod
  path: string
  params?: Record<string, string | number>
  body?: unknown
}

export interface PublicApiTestResult {
  method: PublicApiMethod
  url: string
  status: number
  data: unknown
  rateLimit?: string
  rateLimitRemaining?: string
}
