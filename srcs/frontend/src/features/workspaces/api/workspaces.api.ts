import { api } from '@/lib/api'
import type {
  CreateWorkspacePayload,
  GetWorkspacesParams,
  GetWorkspacesResponse,
  WorkspaceItem,
} from '../types/workspace.types'

type WorkspaceRecord = Omit<WorkspaceItem, 'id' | 'members'> & {
  id: string | number
  members?: WorkspaceItem['members'] | null
}

type ResponseData<T> = T | { data: T }
type WorkspaceList = Omit<GetWorkspacesResponse, 'workspaces'> & {
  workspaces: WorkspaceRecord[]
  pagination?: Omit<GetWorkspacesResponse, 'workspaces'>
}

function unwrap<T>(response: ResponseData<T>): T {
  return typeof response === 'object' && response !== null && 'data' in response
    ? response.data
    : response
}

function normalizeWorkspace(workspace: WorkspaceRecord): WorkspaceItem {
  return {
    ...workspace,
    id: String(workspace.id),
    members: Array.isArray(workspace.members) ? workspace.members : [],
  }
}

async function getWorkspaces(params: GetWorkspacesParams = {}, signal?: AbortSignal): Promise<GetWorkspacesResponse> {
  const query: Record<string, string | number> = {}
  if (params.sort) query.sort = params.sort
  if (params.page !== undefined) query.page = params.page
  if (params.limit !== undefined) query.limit = params.limit
  if (params.search) query.search = params.search
  if (params.filter && params.filter !== 'all') query.filter = params.filter

  const { data } = await api.get<ResponseData<WorkspaceRecord[] | WorkspaceList>>('/workspaces', { params: query, signal })
  const result = unwrap(data)
  if (Array.isArray(result)) return { workspaces: result.map(normalizeWorkspace) }

  const { total, page, limit, totalPages } = result.pagination ?? result
  return { workspaces: result.workspaces.map(normalizeWorkspace), total, page, limit, totalPages }
}

export const workspacesApi = {
  getWorkspaces,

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
