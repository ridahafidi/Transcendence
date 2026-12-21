import { api } from '@/lib/api'
import type { ChatMessagePayload } from '@/lib/socket.types'
import type {
  AddWorkspaceMemberPayload,
  CreateTaskPayload,
  CreateWorkspacePayload,
  GetWorkspacesParams,
  GetWorkspacesResponse,
  TransferOwnershipResult,
  UpdateTaskPayload,
  UpdateWorkspaceMemberRolePayload,
  UpdateWorkspacePayload,
  UpdatedWorkspaceResult,
  WorkspaceChatMessage,
  WorkspaceItem,
  WorkspaceMember,
  WorkspaceMemberRole,
  WorkspaceMessagesResponse,
  WorkspaceTask,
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
  const taskCount = Number(workspace.taskCount ?? 0)
  const progressPercentage = Number(workspace.progressPercentage ?? 0)
  return {
    ...workspace,
    id: String(workspace.id),
    taskCount: Number.isFinite(taskCount) ? taskCount : 0,
    progressPercentage: Number.isFinite(progressPercentage) ? progressPercentage : 0,
    members: Array.isArray(workspace.members) ? workspace.members : [],
  }
}

function normalizeMember(member: WorkspaceMember): WorkspaceMember {
  return {
    ...member,
    id: String(member.id),
  }
}

function normalizeTask(task: WorkspaceTask): WorkspaceTask {
  return {
    ...task,
    id: String(task.id),
    workspaceId: String(task.workspaceId),
    createdBy: String(task.createdBy),
    assignee: task.assignee
      ? {
          ...task.assignee,
          id: String(task.assignee.id),
        }
      : null,
    version: Number(task.version),
  }
}

export function normalizeWorkspaceMessage(
  raw: WorkspaceChatMessage | ChatMessagePayload,
  fallbackWorkspaceId = '',
): WorkspaceChatMessage {
  const sender = raw.sender ?? {
    id: String(('senderId' in raw ? raw.senderId : '') ?? ''),
    username: ('senderUsername' in raw ? raw.senderUsername : '') || 'unknown',
    displayName: 'senderDisplayName' in raw ? (raw.senderDisplayName ?? null) : null,
    badgeColor: ('senderBadgeColor' in raw ? raw.senderBadgeColor : undefined) || '#6366F1',
  }

  return {
    id: String(raw.id),
    workspaceId: String(raw.workspaceId ?? fallbackWorkspaceId),
    content: raw.content,
    sender: {
      id: String(sender.id),
      username: sender.username,
      displayName: sender.displayName ?? null,
      badgeColor: sender.badgeColor || '#6366F1',
    },
    createdAt: raw.createdAt,
  }
}

export function calculateTaskProgress(tasks: WorkspaceTask[]): {
  taskCount: number
  doneTaskCount: number
  progressPercentage: number
} {
  const taskCount = tasks.length
  const doneTaskCount = tasks.filter((task) => task.status === 'DONE').length
  const progressPercentage =
    taskCount === 0 ? 0 : Math.round((doneTaskCount * 100) / taskCount)

  return { taskCount, doneTaskCount, progressPercentage }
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

  async transferOwnership(
    workspaceId: string,
    userId: string,
  ): Promise<TransferOwnershipResult> {
    const { data } = await api.post<RawDataEnvelope<TransferOwnershipResult>>(
      `/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(userId)}/transfer-ownership`,
    )
    const result = unwrapData(data)
    return {
      previousOwnerId: String(result.previousOwnerId),
      newOwnerId: String(result.newOwnerId),
      formerOwnerRole: result.formerOwnerRole,
    }
  },

  async removeMember(workspaceId: string, userId: string): Promise<void> {
    await api.delete(
      `/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(userId)}`,
    )
  },

  async getTasks(workspaceId: string, signal?: AbortSignal): Promise<WorkspaceTask[]> {
    const { data } = await api.get<RawDataEnvelope<WorkspaceTask[]>>(
      `/workspaces/${encodeURIComponent(workspaceId)}/tasks`,
      { signal },
    )
    const tasks = unwrapData(data)
    return Array.isArray(tasks) ? tasks.map(normalizeTask) : []
  },

  async createTask(
    workspaceId: string,
    payload: CreateTaskPayload,
  ): Promise<WorkspaceTask> {
    const { data } = await api.post<RawDataEnvelope<WorkspaceTask>>(
      `/workspaces/${encodeURIComponent(workspaceId)}/tasks`,
      payload,
    )
    return normalizeTask(unwrapData(data))
  },

  async updateTask(
    workspaceId: string,
    taskId: string,
    payload: UpdateTaskPayload,
  ): Promise<WorkspaceTask> {
    const { data } = await api.patch<RawDataEnvelope<WorkspaceTask>>(
      `/workspaces/${encodeURIComponent(workspaceId)}/tasks/${encodeURIComponent(taskId)}`,
      payload,
    )
    return normalizeTask(unwrapData(data))
  },

  async deleteTask(workspaceId: string, taskId: string): Promise<void> {
    await api.delete(
      `/workspaces/${encodeURIComponent(workspaceId)}/tasks/${encodeURIComponent(taskId)}`,
    )
  },

  async getWorkspaceMessages(
    workspaceId: string,
    params: { limit?: number; before?: string } = {},
    signal?: AbortSignal,
  ): Promise<WorkspaceMessagesResponse> {
    const query: Record<string, string | number> = {}
    if (params.limit !== undefined) query.limit = params.limit
    if (params.before) query.before = params.before

    const { data } = await api.get<RawDataEnvelope<WorkspaceMessagesResponse>>(
      `/workspaces/${encodeURIComponent(workspaceId)}/messages`,
      { params: query, signal },
    )
    const inner = unwrapData(data)
    const rawMessages = Array.isArray(inner?.messages) ? inner.messages : []
    const normalized = rawMessages
      .map((msg) => normalizeWorkspaceMessage(msg, workspaceId))
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())

    return {
      messages: normalized,
      pagination: {
        hasMore: Boolean(inner?.pagination?.hasMore),
        nextCursor: inner?.pagination?.nextCursor ? String(inner.pagination.nextCursor) : null,
      },
    }
  },

  async sendWorkspaceMessage(
    workspaceId: string,
    content: string,
  ): Promise<WorkspaceChatMessage> {
    const { data } = await api.post<RawDataEnvelope<WorkspaceChatMessage>>(
      `/workspaces/${encodeURIComponent(workspaceId)}/messages`,
      { content },
    )
    return normalizeWorkspaceMessage(unwrapData(data), workspaceId)
  },
}
