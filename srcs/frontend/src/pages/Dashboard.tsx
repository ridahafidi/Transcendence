import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Calendar, CheckCircle2, Clock, RefreshCw, Users, X } from 'lucide-react'
import { parseApiError } from '@/features/auth/api/auth.api'
import { dashboardApi } from '@/features/dashboard/api/dashboard.api'
import {
  formatLocalDateTime,
  formatRelativeTime,
  getUtcToday,
  utcDateBefore,
  validateCustomDateRange,
  type DashboardQueryParams,
  type DashboardRange,
  type DashboardResponse,
  type DashboardTaskPriority,
} from '@/features/dashboard/types/dashboard.types'
import { useSocket } from '@/features/realtime/context/useSocket'
import type { NotificationPayload } from '@/lib/socket.types'
import { workspacesApi } from '@/features/workspaces/api/workspaces.api'
import type { WorkspaceItem } from '@/features/workspaces/types/workspace.types'
import AppShell from '../components/AppShell'
import { Badge } from '../components/Badge'
import { Card } from '../components/Card'
import { DashboardCharts } from '../features/dashboard/DashboardCharts'
import DashboardExport from '../features/dashboard/DashboardExport'

const PRESET_RANGES: { value: Exclude<DashboardRange, 'custom'>; label: string }[] = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
]

const PRIORITY_LABELS: Record<DashboardTaskPriority, string> = {
  URGENT: 'Urgent',
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low',
}

const PRIORITY_COLORS: Record<DashboardTaskPriority, string> = {
  URGENT: 'font-semibold text-danger',
  HIGH: 'text-danger',
  MEDIUM: 'text-primary',
  LOW: 'text-emerald-400',
}

const CONTROL =
  'rounded-md border border-foreground/15 bg-foreground/5 px-3 py-1.5 text-sm scheme-dark'
const SELECT_CONTROL =
  'rounded-md border border-foreground/15 bg-surface px-3 py-1.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary'

interface DashboardFetchState {
  filterKey: string
  data: DashboardResponse | null
  error: string | null
}

function isTaskOverdue(dueDate: string | null): boolean {
  if (!dueDate) return false
  const dueMs = Date.parse(dueDate)
  return Number.isFinite(dueMs) && dueMs < Date.now()
}

export default function Dashboard() {
  const { socket } = useSocket()
  const [todayUtc] = useState(getUtcToday)
  const [workspaceId, setWorkspaceId] = useState('')
  const [range, setRange] = useState<DashboardRange>('30d')
  const [customFrom, setCustomFrom] = useState(() => utcDateBefore(getUtcToday(), 6))
  const [customTo, setCustomTo] = useState(getUtcToday)

  const [workspaces, setWorkspaces] = useState<WorkspaceItem[]>([])
  const [totalWorkspaces, setTotalWorkspaces] = useState<number | null>(null)
  const [workspacesReloadKey, setWorkspacesReloadKey] = useState(0)
  const [refreshKey, setRefreshKey] = useState(0)
  const [fetchState, setFetchState] = useState<DashboardFetchState>({
    filterKey: '',
    data: null,
    error: null,
  })
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const customValidationError =
    range === 'custom' ? validateCustomDateRange(customFrom, customTo) : null

  const activeQuery = useMemo<DashboardQueryParams>(
    () => ({
      workspaceId: workspaceId || undefined,
      range,
      ...(range === 'custom' ? { from: customFrom, to: customTo } : {}),
    }),
    [workspaceId, range, customFrom, customTo],
  )

  const filterKey =
    range === 'custom'
      ? `${workspaceId}:custom:${customFrom}:${customTo}`
      : `${workspaceId}:${range}`

  // Load user's workspaces for the workspace filter selector
  useEffect(() => {
    const controller = new AbortController()
    let active = true

    workspacesApi
      .getWorkspaces({ limit: 50 }, controller.signal)
      .then((res) => {
        if (active) {
          setWorkspaces(res.workspaces)
          setTotalWorkspaces(res.total ?? res.workspaces.length)
        }
      })
      .catch(() => {
        // Non-fatal: dashboard still works for All workspaces even if workspace list fails
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [workspacesReloadKey])

  useEffect(() => {
    let debounceTimer: number | null = null

    function scheduleWorkspaceReload() {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer)
      }
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null
        setWorkspacesReloadKey((k) => k + 1)
      }, 300)
    }

    function handleAccessRevoked({ workspaceId: revokedId }: { workspaceId: string }) {
      const targetId = String(revokedId)
      setWorkspaces((current) => current.filter((ws) => ws.id !== targetId))
      setTotalWorkspaces((prev) => (prev !== null ? Math.max(0, prev - 1) : null))
      scheduleWorkspaceReload()
    }

    function handleNotification(notification: NotificationPayload) {
      if (notification.entityType?.toUpperCase() === 'WORKSPACE') {
        scheduleWorkspaceReload()
      }
    }

    socket.on('dashboard:invalidate', scheduleWorkspaceReload)
    socket.on('workspace:access_revoked', handleAccessRevoked)
    socket.on('notification:new', handleNotification)
    socket.on('connect', scheduleWorkspaceReload)

    return () => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer)
      }
      socket.off('dashboard:invalidate', scheduleWorkspaceReload)
      socket.off('workspace:access_revoked', handleAccessRevoked)
      socket.off('notification:new', handleNotification)
      socket.off('connect', scheduleWorkspaceReload)
    }
  }, [socket])

  useEffect(() => {
    if (customValidationError) return

    let active = true
    let inFlight = false
    let pendingFollowUp = false
    let activeController: AbortController | null = null
    let debounceTimer: number | null = null

    function executeFetch(background: boolean) {
      if (!active) return

      if (background && inFlight) {
        pendingFollowUp = true
        return
      }

      if (!background) {
        activeController?.abort()
        pendingFollowUp = false
      }

      const controller = new AbortController()
      activeController = controller
      inFlight = true
      if (background) {
        setIsRefreshing(true)
      }

      dashboardApi
        .getDashboard(activeQuery, controller.signal)
        .then((result) => {
          if (!active || controller.signal.aborted) return
          setFetchState({
            filterKey,
            data: result,
            error: null,
          })
        })
        .catch((err) => {
          if (!active || controller.signal.aborted) return
          const parsed = parseApiError(err)

          if (parsed.status === 404 && activeQuery.workspaceId) {
            setActionError(
              'The selected workspace is no longer available. Switched back to All workspaces.',
            )
            setWorkspaceId('')
            setWorkspacesReloadKey((k) => k + 1)
            return
          }

          setFetchState((prev) => ({
            filterKey,
            data: prev.filterKey === filterKey ? prev.data : null,
            error: parsed.message,
          }))
        })
        .finally(() => {
          if (activeController === controller) {
            inFlight = false
          }
          if (!active) return
          setIsRefreshing(false)
          if (pendingFollowUp) {
            pendingFollowUp = false
            executeFetch(true)
          }
        })
    }

    function scheduleInvalidationRefresh() {
      if (!active) return
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer)
      }
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null
        executeFetch(true)
      }, 300)
    }

    function triggerPeriodicRefresh() {
      if (active && document.visibilityState === 'visible') {
        executeFetch(true)
      }
    }

    executeFetch(false)

    socket.on('dashboard:invalidate', scheduleInvalidationRefresh)
    socket.on('connect', scheduleInvalidationRefresh)

    const intervalId = window.setInterval(triggerPeriodicRefresh, 60_000)
    document.addEventListener('visibilitychange', triggerPeriodicRefresh)

    return () => {
      active = false
      activeController?.abort()
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer)
      }
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', triggerPeriodicRefresh)
      socket.off('dashboard:invalidate', scheduleInvalidationRefresh)
      socket.off('connect', scheduleInvalidationRefresh)
    }
  }, [activeQuery, filterKey, customValidationError, refreshKey, socket])

  const selectedWorkspace = workspaces.find((ws) => ws.id === workspaceId)
  const workspaceLabel = selectedWorkspace ? selectedWorkspace.name : 'All workspaces'
  const workspaceCount = totalWorkspaces ?? workspaces.length

  const isInitialLoading = !customValidationError && fetchState.filterKey !== filterKey
  const dashboard = fetchState.filterKey === filterKey ? fetchState.data : null
  const loadError = fetchState.filterKey === filterKey ? fetchState.error : null

  const onlineMembersDisplay = dashboard
    ? dashboard.summary.totalMembers === 0
      ? '0'
      : `${dashboard.summary.onlineMembers} / ${dashboard.summary.totalMembers}`
    : '—'
  const onlineMembersDetail = dashboard
    ? dashboard.summary.totalMembers === 0
      ? 'No workspaces yet'
      : `${Math.round((dashboard.summary.onlineMembers * 100) / dashboard.summary.totalMembers)}% online now`
    : 'Connected team members'

  const metrics = [
    {
      label: 'Active tasks',
      value: dashboard ? String(dashboard.summary.activeTasks) : '—',
      detail: 'To do & in progress',
      danger: false,
      icon: Clock,
    },
    {
      label: 'My completed tasks',
      value: dashboard ? String(dashboard.summary.completedTasks) : '—',
      detail: 'Assigned to you & done',
      danger: false,
      icon: CheckCircle2,
    },
    {
      label: 'Online members',
      value: onlineMembersDisplay,
      detail: onlineMembersDetail,
      danger: false,
      icon: Users,
    },
    {
      label: 'Overdue tasks',
      value: dashboard ? String(dashboard.summary.overdueTasks) : '—',
      detail:
        dashboard && dashboard.summary.overdueTasks > 0
          ? 'Past deadline'
          : 'All deadlines on track',
      danger: Boolean(dashboard && dashboard.summary.overdueTasks > 0),
      icon: Calendar,
    },
  ]

  function handleManualRefresh() {
    setActionError(null)
    setRefreshKey((k) => k + 1)
    setWorkspacesReloadKey((k) => k + 1)
  }

  return (
    <AppShell
      activePage="/dashboard"
      search={
        <form action="/friends" className="w-full max-w-sm">
          <input
            type="search"
            name="q"
            required
            aria-label="Find a user"
            placeholder="Search people…"
            className={`w-full ${CONTROL} placeholder:text-muted`}
          />
        </form>
      }
    >
      <main className="flex flex-1 flex-col gap-3 px-4 py-4 sm:px-7 md:[@media(max-height:760px)]:gap-2 md:[@media(max-height:760px)]:py-2 print:block print:p-0">
        <header className="flex flex-wrap items-center justify-between gap-3 print:block">
          <div className="print:hidden">
            <h1 className="text-2xl leading-tight font-semibold uppercase">Dashboard</h1>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-muted">
              <span>{workspaceLabel}</span>
              <span
                aria-live="polite"
                className="rounded-full border border-foreground/15 bg-foreground/5 px-2 py-0.5 text-xs font-medium text-primary"
              >
                {totalWorkspaces === null
                  ? '…'
                  : `${workspaceCount} ${workspaceCount === 1 ? 'workspace' : 'workspaces'}`}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:block">
            <button
              type="button"
              disabled={isInitialLoading || isRefreshing || Boolean(customValidationError)}
              onClick={handleManualRefresh}
              className={`${CONTROL} inline-flex cursor-pointer items-center gap-1.5 hover:bg-foreground/10 disabled:cursor-not-allowed disabled:opacity-50 print:hidden`}
              aria-label="Refresh dashboard"
            >
              <RefreshCw
                className={`size-4 ${isInitialLoading || isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>
            <DashboardExport
              query={activeQuery}
              dashboard={dashboard}
              workspaceLabel={workspaceLabel}
              disabled={Boolean(customValidationError)}
              onError={(message) => {
                setActionError(message)
                setFeedback(null)
              }}
              onExported={(filename) => {
                setFeedback(`Downloaded ${filename}`)
                setActionError(null)
              }}
            />
          </div>
        </header>

        {customValidationError && (
          <div
            className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger print:hidden"
            role="alert"
          >
            {customValidationError}
          </div>
        )}

        {feedback && (
          <div
            className="flex items-center justify-between gap-2 rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-sm text-success print:hidden"
            role="status"
          >
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss notification"
              className="cursor-pointer rounded p-0.5 hover:bg-success/20"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {(loadError || actionError) && (
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger print:hidden"
            role="alert"
          >
            <span>{actionError ?? loadError}</span>
            <div className="flex items-center gap-2">
              {loadError && (
                <button
                  type="button"
                  onClick={handleManualRefresh}
                  className="cursor-pointer rounded border border-danger/40 px-2.5 py-0.5 text-xs hover:bg-danger/20"
                >
                  Retry
                </button>
              )}
              {actionError && (
                <button
                  type="button"
                  onClick={() => setActionError(null)}
                  aria-label="Dismiss error"
                  className="cursor-pointer rounded p-0.5 hover:bg-danger/20"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-1 flex-col gap-3 lg:gap-4 md:[@media(max-height:760px)]:gap-2 print:hidden">
          <dl className="grid shrink-0 grid-cols-2 gap-2 md:grid-cols-4 lg:gap-4">
            {metrics.map(({ label, value, detail, danger, icon: Icon }) => (
              <div
                key={label}
                className="min-w-0 rounded-lg border border-foreground/10 bg-surface px-3 py-2 lg:px-4 lg:py-[clamp(0.5rem,1.4dvh,1.25rem)]"
              >
                <dt className="flex items-center justify-between gap-1 text-xs text-muted">
                  <span>{label}</span>
                  <Icon className="size-3.5 shrink-0 opacity-70" aria-hidden="true" />
                </dt>
                <dd className={`mt-1 text-xl leading-tight font-medium ${isInitialLoading ? 'animate-pulse text-muted' : ''}`}>
                  {value}
                </dd>
                <dd className={danger ? 'text-xs text-danger' : 'text-xs text-muted'}>{detail}</dd>
              </div>
            ))}
          </dl>
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter dashboard by workspace"
              value={workspaceId}
              onChange={(event) => {
                setActionError(null)
                setWorkspaceId(event.target.value)
              }}
              className={SELECT_CONTROL}
            >
              <option value="">
                {totalWorkspaces === null ? 'All workspaces' : `All workspaces (${workspaceCount})`}
              </option>
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
            </select>
          </div>
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Dashboard date range"
          >
            {PRESET_RANGES.map(({ value, label }) => (
              <button
                type="button"
                key={value}
                aria-pressed={range === value}
                onClick={() => setRange(value)}
                className={`${CONTROL} cursor-pointer aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-background`}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={range === 'custom'}
              onClick={() => setRange('custom')}
              className={`${CONTROL} cursor-pointer aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-background`}
            >
              Custom
            </button>
            {range === 'custom' && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  aria-label="Dashboard start date"
                  max={customTo || todayUtc}
                  value={customFrom}
                  onChange={(event) => setCustomFrom(event.target.value)}
                  className={CONTROL}
                />
                <input
                  type="date"
                  aria-label="Dashboard end date"
                  min={customFrom || undefined}
                  max={todayUtc}
                  value={customTo}
                  onChange={(event) => setCustomTo(event.target.value)}
                  className={CONTROL}
                />
              </div>
            )}
          </div>
        </div>
        <div className="print:hidden">
          <p className="text-sm text-muted">
            {workspaceLabel}
            {dashboard?.dateRange.from && dashboard?.dateRange.to
              ? ` · ${dashboard.dateRange.from} to ${dashboard.dateRange.to}`
              : ''}
          </p>
        </div>
          {isInitialLoading && !dashboard ? (
            <div className="grid flex-1 gap-3 md:grid-cols-3 lg:gap-4">
              {Array.from({ length: 3 }, (_, idx) => (
                <div
                  key={idx}
                  className="min-h-44 animate-pulse rounded-xl border border-foreground/15 bg-surface/55 p-4"
                />
              ))}
            </div>
            
          ) : dashboard ? (
            <DashboardCharts
              tasksCreated={dashboard.tasksCreated}
              messagesSent={dashboard.messagesSent}
              tasksByStatus={dashboard.tasksByStatus}
              dateRange={dashboard.dateRange}
            />
          ) : (
            <Card role="status" className="text-sm text-muted">
              Unable to load dashboard charts.
            </Card>
          )}

          <div className="flex flex-col gap-3 md:flex-1 md:flex-row lg:gap-4">
            <Card className="flex flex-col !p-3 md:flex-1 md:!p-[clamp(0.75rem,1.6dvh,1.5rem)]">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="font-medium">Recent activity</h2>
                <span className="text-xs text-muted">
                  {dashboard ? `${dashboard.recentActivity.length} latest` : ''}
                </span>
              </div>
              {isInitialLoading && !dashboard ? (
                <p className="text-sm text-muted">Loading recent activity…</p>
              ) : !dashboard || dashboard.recentActivity.length === 0 ? (
                <p className="text-sm text-muted">No recent activity yet.</p>
              ) : (
                <ul className="flex max-h-72 flex-1 flex-col gap-2 overflow-y-auto pr-1 text-sm" role="list">
                  {dashboard.recentActivity.map((event) => {
                    const actor = event.actorName?.trim() || 'Someone'
                    return (
                      <li
                        key={event.id}
                        className="flex items-start justify-between gap-2 rounded-md border border-foreground/10 bg-foreground/5 px-3 py-2"
                      >
                        <Link
                          to={`/workspaces/${encodeURIComponent(event.workspaceId)}`}
                          className="min-w-0 flex-1 hover:text-primary"
                        >
                          <p className="wrap-anywhere">
                            {event.type === 'TASK_CREATED' ? (
                              <>
                                <span className="font-medium">{actor}</span> created “
                                {event.taskTitle ?? 'a task'}” in{' '}
                                <span className="font-medium">{event.workspaceName}</span>
                              </>
                            ) : (
                              <>
                                <span className="font-medium">{actor}</span> joined{' '}
                                <span className="font-medium">{event.workspaceName}</span>
                              </>
                            )}
                          </p>
                        </Link>
                        <time
                          dateTime={event.occurredAt}
                          title={formatLocalDateTime(event.occurredAt)}
                          className="shrink-0 text-xs text-muted"
                        >
                          {formatRelativeTime(event.occurredAt)}
                        </time>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Card>

            <Card className="flex flex-col !p-3 md:flex-1 md:!p-[clamp(0.75rem,1.6dvh,1.5rem)]">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="font-medium">My tasks</h2>
                <span className="text-xs text-muted">
                  {dashboard ? `${dashboard.myTasks.length} open` : ''}
                </span>
              </div>
              {isInitialLoading && !dashboard ? (
                <p className="text-sm text-muted">Loading your tasks…</p>
              ) : !dashboard || dashboard.myTasks.length === 0 ? (
                <p className="text-sm text-muted">No unfinished tasks assigned to you.</p>
              ) : (
                <ul className="flex max-h-72 flex-1 flex-col gap-2 overflow-y-auto pr-1 text-sm" role="list">
                  {dashboard.myTasks.map((task) => {
                    const overdue = isTaskOverdue(task.dueDate)
                    return (
                      <li
                        key={task.id}
                        className="rounded-md border border-foreground/10 bg-foreground/5 px-3 py-2"
                      >
                        <Link
                          to={`/workspaces/${encodeURIComponent(task.workspaceId)}`}
                          className="flex flex-wrap items-center gap-x-2 gap-y-1 hover:text-primary"
                        >
                          <span className="mr-auto min-w-0 font-medium wrap-anywhere">
                            {task.title}
                          </span>
                          <span className={`text-xs ${PRIORITY_COLORS[task.priority]}`}>
                            {PRIORITY_LABELS[task.priority]}
                          </span>
                          <Badge tone={task.status === 'IN_PROGRESS' ? 'accent' : 'neutral'}>
                            {task.status === 'IN_PROGRESS' ? 'In progress' : 'To do'}
                          </Badge>
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-muted">{task.workspaceName}</span>
                          <span className={overdue ? 'font-medium text-danger' : 'text-muted'}>
                            {task.dueDate ? `Due ${formatLocalDateTime(task.dueDate)}` : 'No deadline'}
                          </span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Card>
          </div>
        </div>
      </main>
    </AppShell>
  )
}
