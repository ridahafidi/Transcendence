import { api } from '@/lib/api'
import type {
  CreateWorkspacePayload,
  GetWorkspacesParams,
  GetWorkspacesResponse,
  WorkspaceItem,
} from '../types/workspace.types'

interface PaginatedWorkspacesBody {
  workspaces?: WorkspaceItem[]
  total?: number
  page?: number
  limit?: number
  totalPages?: number
  pagination?: {
    total?: number
    page?: number
    limit?: number
    totalPages?: number
  }
}

type RawWorkspacePayload =
  | WorkspaceItem
  | { workspace: WorkspaceItem }
  | { data: WorkspaceItem | { workspace: WorkspaceItem } }

type RawWorkspacesPayload =
  | WorkspaceItem[]
  | PaginatedWorkspacesBody
  | { data: WorkspaceItem[] | PaginatedWorkspacesBody }

function normalizeWorkspace(workspace: WorkspaceItem): WorkspaceItem {
  return {
    ...workspace,
    id: String(workspace.id),
    taskCount: workspace.taskCount ?? 0,
    progressPercentage: workspace.progressPercentage ?? 0,
    members: Array.isArray(workspace.members) ? workspace.members : [],
  }
}

function unwrapWorkspace(payload: RawWorkspacePayload): WorkspaceItem {
  const inner = 'data' in payload ? payload.data : payload
  const workspace = 'workspace' in inner ? inner.workspace : inner
  return normalizeWorkspace(workspace)
}

export const workspacesApi = {
  async getWorkspaces(
    params: GetWorkspacesParams = {},
    signal?: AbortSignal,
  ): Promise<GetWorkspacesResponse> {
    const query: Record<string, string | number> = {}
    if (params.sort) query.sort = params.sort
    if (params.page !== undefined) query.page = params.page
    if (params.limit !== undefined) query.limit = params.limit
    if (params.search) query.search = params.search
    if (params.filter && params.filter !== 'all') query.filter = params.filter

    const { data } = await api.get<RawWorkspacesPayload>('/workspaces', {
      params: query,
      signal,
    })
    const inner: WorkspaceItem[] | PaginatedWorkspacesBody =
      !Array.isArray(data) && 'data' in data ? data.data : data

    if (Array.isArray(inner)) {
      return { workspaces: inner.map(normalizeWorkspace) }
    }

    const pagination = inner.pagination
    return {
      workspaces: Array.isArray(inner.workspaces)
        ? inner.workspaces.map(normalizeWorkspace)
        : [],
      total: pagination?.total ?? inner.total,
      page: pagination?.page ?? inner.page,
      limit: pagination?.limit ?? inner.limit,
      totalPages: pagination?.totalPages ?? inner.totalPages,
    }
  },

  async getWorkspaceById(id: string, signal?: AbortSignal): Promise<WorkspaceItem | null> {
    const { data } = await api.get<RawWorkspacePayload>(
      `/workspaces/${encodeURIComponent(id)}`,
      { signal },
    )
    return unwrapWorkspace(data)
  },

  async createWorkspace(payload: CreateWorkspacePayload): Promise<WorkspaceItem> {
    const { data } = await api.post<RawWorkspacePayload>('/workspaces', payload)
    return unwrapWorkspace(data)
  },
}
