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
  async getWorkspaces(params: GetWorkspacesParams = {}): Promise<GetWorkspacesResponse> {
    const query: Record<string, string | number> = {}
    if (params.sort) query.sort = params.sort
    if (params.page !== undefined) query.page = params.page
    if (params.limit !== undefined) query.limit = params.limit
    if (params.search) query.search = params.search
    if (params.filter && params.filter !== 'all') query.filter = params.filter

    const { data } = await api.get<RawWorkspacesPayload>('/workspaces', { params: query })
    const inner = !Array.isArray(data) && 'data' in data && data.data ? data.data : data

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
    // The workspace list contains the details and is scoped to the signed-in user.
    let page = 1
    while (true) {
      const result = await getWorkspaces({ page, limit: 50 }, signal)
      const workspace = result.workspaces.find((item) => item.id === id)
      if (workspace) return workspace
      if (!result.workspaces.length || page >= (result.totalPages ?? 1)) return null
      page++
    }
  },

  async createWorkspace(payload: CreateWorkspacePayload): Promise<WorkspaceItem> {
    const { data } = await api.post<ResponseData<WorkspaceRecord | { workspace: WorkspaceRecord }>>('/workspaces', payload)
    const result = unwrap(data)
    return normalizeWorkspace('workspace' in result ? result.workspace : result)
  },
}
