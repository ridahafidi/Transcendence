export type DashboardRange = '7d' | '30d' | '90d' | 'custom'

export type DashboardActivityType = 'TASK_CREATED' | 'MEMBER_JOINED'

export type DashboardTaskStatus = 'TODO' | 'IN_PROGRESS'

export type DashboardTaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'

export interface DashboardSummary {
  activeTasks: number
  completedTasks: number
  onlineMembers: number
  totalMembers: number
  overdueTasks: number
}

export interface DailyCount {
  date: string
  count: number
}

export interface DashboardDateRange {
  from: string
  to: string
}

export interface TasksByStatus {
  TODO: number
  IN_PROGRESS: number
  DONE: number
}

export interface DashboardActivity {
  id: string
  type: DashboardActivityType
  actorId: string | null
  actorName: string | null
  workspaceId: string
  workspaceName: string
  taskId: string | null
  taskTitle: string | null
  occurredAt: string
}

export interface DashboardTask {
  id: string
  title: string
  workspaceId: string
  workspaceName: string
  status: DashboardTaskStatus
  priority: DashboardTaskPriority
  dueDate: string | null
}

export interface DashboardResponse {
  summary: DashboardSummary
  tasksByStatus: TasksByStatus
  dateRange: DashboardDateRange
  tasksCreated: DailyCount[]
  messagesSent: DailyCount[]
  myTasks: DashboardTask[]
  recentActivity: DashboardActivity[]
}

export interface DashboardQueryParams {
  workspaceId?: string
  range: DashboardRange
  from?: string
  to?: string
}

const DAY_MS = 86_400_000
const DATE_RE = /^[1-9]\d{3}-\d{2}-\d{2}$/

export function getUtcToday(): string {
  return new Date().toISOString().slice(0, 10)
}

export function utcDateBefore(isoDate: string, daysAgo: number): string {
  const timestamp = Date.parse(`${isoDate}T00:00:00Z`)
  if (!Number.isFinite(timestamp)) return getUtcToday()
  return new Date(timestamp - daysAgo * DAY_MS).toISOString().slice(0, 10)
}

export function validateCustomDateRange(from: string, to: string): string | null {
  if (!from || !to) {
    return 'Select both start and end dates for a custom range.'
  }
  if (!DATE_RE.test(from) || !DATE_RE.test(to)) {
    return 'Dates must use YYYY-MM-DD format.'
  }
  const fromMs = Date.parse(`${from}T00:00:00Z`)
  const toMs = Date.parse(`${to}T00:00:00Z`)
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) {
    return 'Enter valid calendar dates.'
  }
  if (from > to) {
    return 'Start date cannot be after end date.'
  }
  const todayUtc = getUtcToday()
  if (to > todayUtc) {
    return 'End date cannot be in the future (UTC).'
  }
  const spanDays = Math.floor((toMs - fromMs) / DAY_MS) + 1
  if (spanDays > 90) {
    return 'Custom date range cannot exceed 90 days.'
  }
  return null
}

/**
 * Formats a YYYY-MM-DD calendar date without timezone shift.
 */
export function formatCalendarDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number)
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate
  const [year, month, day] = parts
  const date = new Date(Date.UTC(year, month - 1, day))
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

export function formatLocalDateTime(isoTimestamp: string | null): string {
  if (!isoTimestamp) return 'No deadline'
  const date = new Date(isoTimestamp)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatRelativeTime(isoTimestamp: string): string {
  const time = Date.parse(isoTimestamp)
  if (!Number.isFinite(time)) return '—'
  const diffSeconds = Math.max(0, Math.floor((Date.now() - time) / 1000))
  if (diffSeconds < 45) return 'Just now'
  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) return `${diffMinutes}m ago`
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 30) return `${diffDays}d ago`
  return new Date(time).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })
}
