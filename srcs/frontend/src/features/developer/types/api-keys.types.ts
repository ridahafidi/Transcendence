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

export interface PublicApiTestResult {
  status: number
  data: PublicUserMeResponse | { message?: string }
  rateLimit?: string
  rateLimitRemaining?: string
}
