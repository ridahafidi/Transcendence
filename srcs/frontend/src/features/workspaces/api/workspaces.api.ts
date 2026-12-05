import { api } from '@/lib/api'
import type {
  CreateWorkspacePayload,
  GetWorkspacesParams,
  GetWorkspacesResponse,
  WorkspaceItem,
} from '../types/workspace.types'

type RawWorkspacePayload = WorkspaceItem | { workspace: WorkspaceItem }
type RawWorkspacesPayload = WorkspaceItem[] | GetWorkspacesResponse

function unwrapWorkspace(data: RawWorkspacePayload): WorkspaceItem {
  if ('workspace' in data) {
    return data.workspace
  }
  return data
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
    if (Array.isArray(data)) {
      return { workspaces: data }
    }
    return {
      workspaces: Array.isArray(data.workspaces) ? data.workspaces : [],
      total: data.total,
      page: data.page,
      limit: data.limit,
      totalPages: data.totalPages,
    }
  },

  async getWorkspaceById(id: string): Promise<WorkspaceItem> {
    const { data } = await api.get<RawWorkspacePayload>(`/workspaces/${encodeURIComponent(id)}`)
    return unwrapWorkspace(data)
  },

  async createWorkspace(payload: CreateWorkspacePayload): Promise<WorkspaceItem> {
    const { data } = await api.post<RawWorkspacePayload>('/workspaces', payload)
    return unwrapWorkspace(data)
  },
}
