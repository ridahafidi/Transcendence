import { api } from '@/lib/api'
import type {
  CreateWorkspacePayload,
  GetWorkspacesParams,
  GetWorkspacesResponse,
  WorkspaceItem,
} from '../types/workspace.types'

type RawWorkspacePayload =
  | WorkspaceItem
  | { workspace: WorkspaceItem }
  | { data: WorkspaceItem | { workspace: WorkspaceItem } }
type RawWorkspaceListResult = WorkspaceItem[] | (GetWorkspacesResponse & {
  pagination?: Pick<GetWorkspacesResponse, 'page' | 'limit' | 'total' | 'totalPages'>
})
type RawWorkspacesPayload = RawWorkspaceListResult | { data: RawWorkspaceListResult }

function unwrapWorkspace(data: RawWorkspacePayload): WorkspaceItem {
  if ('data' in data) {
    return unwrapWorkspace(data.data)
  }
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

    const { data: response } = await api.get<RawWorkspacesPayload>('/workspaces', { params: query })
    const result = 'data' in response ? response.data : response
    if (Array.isArray(result)) {
      return { workspaces: result }
    }
    return {
      workspaces: Array.isArray(result.workspaces) ? result.workspaces : [],
      total: result.total ?? result.pagination?.total,
      page: result.page ?? result.pagination?.page,
      limit: result.limit ?? result.pagination?.limit,
      totalPages: result.totalPages ?? result.pagination?.totalPages,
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
