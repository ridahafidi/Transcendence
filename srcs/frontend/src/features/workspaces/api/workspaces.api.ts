import { api } from '@/lib/api'
import type {
  AddWorkspaceMemberPayload,
  CreateWorkspacePayload,
  GetWorkspacesParams,
  GetWorkspacesResponse,
  UpdateWorkspaceMemberRolePayload,
  UpdateWorkspacePayload,
  UpdatedWorkspaceResult,
  WorkspaceItem,
  WorkspaceMember,
  WorkspaceMemberRole,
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

type RawDataEnvelope<T> = T | { data: T }

function unwrapData<T>(payload: RawDataEnvelope<T>): T {
  if (typeof payload === 'object' && payload !== null && 'data' in payload) {
    return payload.data
  }
  return payload
}

function normalizeWorkspace(workspace: WorkspaceItem): WorkspaceItem {
  return {
    ...workspace,
    id: String(workspace.id),
    taskCount: workspace.taskCount ?? 0,
    progressPercentage: workspace.progressPercentage ?? 0,
    members: Array.isArray(workspace.members) ? workspace.members : [],
  }
}

function normalizeMember(member: WorkspaceMember): WorkspaceMember {
  return {
    ...member,
    id: String(member.id),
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
<<<<<<< HEAD
  },

  async updateWorkspace(
    id: string,
    payload: UpdateWorkspacePayload,
  ): Promise<UpdatedWorkspaceResult> {
    const { data } = await api.patch<RawDataEnvelope<UpdatedWorkspaceResult>>(
      `/workspaces/${encodeURIComponent(id)}`,
      payload,
    )
    const updated = unwrapData(data)
    return {
      ...updated,
      id: String(updated.id),
    }
  },

  async deleteWorkspace(id: string): Promise<void> {
    await api.delete(`/workspaces/${encodeURIComponent(id)}`)
  },

  async getMembers(workspaceId: string, signal?: AbortSignal): Promise<WorkspaceMember[]> {
    const { data } = await api.get<RawDataEnvelope<WorkspaceMember[]>>(
      `/workspaces/${encodeURIComponent(workspaceId)}/members`,
      { signal },
    )
    const members = unwrapData(data)
    return Array.isArray(members) ? members.map(normalizeMember) : []
  },

  async addMember(
    workspaceId: string,
    payload: AddWorkspaceMemberPayload,
  ): Promise<{ userId: string; role: WorkspaceMemberRole; joinedAt: string }> {
    const { data } = await api.post<
      RawDataEnvelope<{ userId: string; role: WorkspaceMemberRole; joinedAt: string }>
    >(`/workspaces/${encodeURIComponent(workspaceId)}/members`, payload)
    const added = unwrapData(data)
    return {
      ...added,
      userId: String(added.userId),
    }
  },

  async updateMemberRole(
    workspaceId: string,
    userId: string,
    payload: UpdateWorkspaceMemberRolePayload,
  ): Promise<{ userId: string; role: WorkspaceMemberRole }> {
    const { data } = await api.patch<
      RawDataEnvelope<{ userId: string; role: WorkspaceMemberRole }>
    >(
      `/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(userId)}`,
      payload,
    )
    const updated = unwrapData(data)
    return {
      ...updated,
      userId: String(updated.userId),
    }
  },

  async removeMember(workspaceId: string, userId: string): Promise<void> {
    await api.delete(
      `/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(userId)}`,
    )
=======
>>>>>>> dev
  },
}
