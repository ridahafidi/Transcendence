import axios from 'axios'
import { api } from '@/lib/api'
import type {
  DailyCount,
  DashboardActivity,
  DashboardQueryParams,
  DashboardResponse,
  DashboardTask,
} from '../types/dashboard.types'

interface RawDashboardEnvelope {
  data?: DashboardResponse
}

function buildDashboardQuery(params: DashboardQueryParams): Record<string, string> {
  const query: Record<string, string> = { range: params.range }
  const trimmedWorkspaceId = params.workspaceId?.trim()
  if (trimmedWorkspaceId) {
    query.workspaceId = trimmedWorkspaceId
  }
  if (params.range === 'custom') {
    if (params.from) query.from = params.from
    if (params.to) query.to = params.to
  }
  return query
}

function normalizeDailyCounts(items?: DailyCount[]): DailyCount[] {
  if (!Array.isArray(items)) return []
  return items.map((item) => ({
    date: String(item.date),
    count: Number(item.count ?? 0),
  }))
}

function normalizeTask(task: DashboardTask): DashboardTask {
  return {
    id: String(task.id),
    title: task.title,
    workspaceId: String(task.workspaceId),
    workspaceName: task.workspaceName,
    status: task.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'TODO',
    priority: task.priority,
    dueDate: task.dueDate ?? null,
  }
}

function normalizeActivity(activity: DashboardActivity): DashboardActivity {
  return {
    id: String(activity.id),
    type: activity.type === 'MEMBER_JOINED' ? 'MEMBER_JOINED' : 'TASK_CREATED',
    actorId: activity.actorId !== null && activity.actorId !== undefined ? String(activity.actorId) : null,
    actorName: activity.actorName ?? null,
    workspaceId: String(activity.workspaceId),
    workspaceName: activity.workspaceName,
    taskId: activity.taskId !== null && activity.taskId !== undefined ? String(activity.taskId) : null,
    taskTitle: activity.taskTitle ?? null,
    occurredAt: activity.occurredAt,
  }
}

function normalizeDashboard(raw: DashboardResponse): DashboardResponse {
  return {
    summary: {
      activeTasks: Number(raw.summary?.activeTasks ?? 0),
      completedTasks: Number(raw.summary?.completedTasks ?? 0),
      onlineMembers: Number(raw.summary?.onlineMembers ?? 0),
      totalMembers: Number(raw.summary?.totalMembers ?? 0),
      overdueTasks: Number(raw.summary?.overdueTasks ?? 0),
    },
    tasksByStatus: {
      TODO: Number(raw.tasksByStatus?.TODO ?? 0),
      IN_PROGRESS: Number(raw.tasksByStatus?.IN_PROGRESS ?? 0),
      DONE: Number(raw.tasksByStatus?.DONE ?? 0),
    },
    dateRange: {
      from: String(raw.dateRange?.from ?? ''),
      to: String(raw.dateRange?.to ?? ''),
    },
    tasksCreated: normalizeDailyCounts(raw.tasksCreated),
    messagesSent: normalizeDailyCounts(raw.messagesSent),
    myTasks: Array.isArray(raw.myTasks) ? raw.myTasks.map(normalizeTask) : [],
    recentActivity: Array.isArray(raw.recentActivity)
      ? raw.recentActivity.map(normalizeActivity)
      : [],
  }
}

function extractFilenameFromHeader(header?: string): string | null {
  if (!header) return null
  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(header)
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim())
    } catch {
      return utf8Match[1].trim()
    }
  }
  const plainMatch = /filename="([^"]+)"/i.exec(header) ?? /filename=([^;]+)/i.exec(header)
  return plainMatch?.[1]?.trim() || null
}

async function extractBlobErrorMessage(err: unknown): Promise<string | null> {
  if (!axios.isAxiosError(err) || !(err.response?.data instanceof Blob)) {
    return null
  }
  try {
    const text = await err.response.data.text()
    const parsed = JSON.parse(text) as { error?: { message?: string }; message?: string }
    return parsed?.error?.message ?? parsed?.message ?? null
  } catch {
    return null
  }
}

export const dashboardApi = {
  async getDashboard(
    params: DashboardQueryParams,
    signal?: AbortSignal,
  ): Promise<DashboardResponse> {
    const { data } = await api.get<RawDashboardEnvelope | DashboardResponse>('/dashboard', {
      params: buildDashboardQuery(params),
      signal,
    })

    const inner =
      data && typeof data === 'object' && 'data' in data && data.data
        ? data.data
        : (data as DashboardResponse)

    return normalizeDashboard(inner)
  },

  async exportDashboardCsv(
    params: DashboardQueryParams,
    fallbackRange?: { from: string; to: string },
    signal?: AbortSignal,
  ): Promise<string> {
    try {
      const response = await api.get<Blob>('/dashboard/export', {
        params: buildDashboardQuery(params),
        responseType: 'blob',
        signal,
        timeout: 30000,
      })

      const disposition = response.headers['content-disposition'] as string | undefined
      const fallbackName =
        fallbackRange?.from && fallbackRange?.to
          ? `nexa-dashboard-${fallbackRange.from}-${fallbackRange.to}.csv`
          : 'nexa-dashboard.csv'
      const filename = extractFilenameFromHeader(disposition) ?? fallbackName

      const blobUrl = URL.createObjectURL(response.data)
      try {
        const link = document.createElement('a')
        link.href = blobUrl
        link.download = filename
        document.body.appendChild(link)
        link.click()
        link.remove()
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000)
      }

      return filename
    } catch (err) {
      const blobMessage = await extractBlobErrorMessage(err)
      if (blobMessage) {
        throw new Error(blobMessage, { cause: err })
      }
      throw err
    }
  },
}
