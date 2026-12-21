import {
  formatCalendarDate,
  type DailyCount,
  type DashboardDateRange,
  type TasksByStatus,
} from './types/dashboard.types'

const PANEL =
  'flex min-w-0 flex-1 flex-col rounded-xl border border-foreground/20 bg-surface/55 p-[clamp(0.5rem,1.5dvh,1rem)]'
const PLOT =
  'relative min-h-28 flex-1 md:min-h-[clamp(3.5rem,12dvh,9rem)] md:[@media(max-height:760px)]:min-h-12'

export function DashboardCharts({
  tasksCreated,
  messagesSent,
  tasksByStatus,
  dateRange,
}: {
  tasksCreated: DailyCount[]
  messagesSent: DailyCount[]
  tasksByStatus: TasksByStatus
  dateRange: DashboardDateRange
}) {
  const maxTasksCreated = Math.max(1, ...tasksCreated.map((point) => point.count))
  const totalTasksCreated = tasksCreated.reduce((sum, point) => sum + point.count, 0)

  const maxMessages = Math.max(1, ...messagesSent.map((point) => point.count))
  const totalMessages = messagesSent.reduce((sum, point) => sum + point.count, 0)

  const messagePoints = messagesSent.map((point, index) => ({
    date: point.date,
    count: point.count,
    x: messagesSent.length <= 1 ? 50 : (index * 100) / (messagesSent.length - 1),
    y: 95 - (point.count / maxMessages) * 85,
  }))

  const todoCount = tasksByStatus.TODO
  const inProgressCount = tasksByStatus.IN_PROGRESS
  const doneCount = tasksByStatus.DONE
  const totalStatusTasks = todoCount + inProgressCount + doneCount

  const toDoEnd = totalStatusTasks > 0 ? (todoCount / totalStatusTasks) * 100 : 0
  const inProgressEnd =
    totalStatusTasks > 0 ? ((todoCount + inProgressCount) / totalStatusTasks) * 100 : 0

  const statusBreakdown = [
    { label: 'To do', count: todoCount, color: 'bg-primary' },
    { label: 'In progress', count: inProgressCount, color: 'bg-info' },
    { label: 'Done', count: doneCount, color: 'bg-emerald-400' },
  ]

  const rangeFromLabel = dateRange.from ? formatCalendarDate(dateRange.from) : ''
  const rangeToLabel = dateRange.to ? formatCalendarDate(dateRange.to) : ''

  return (
    <div className="flex flex-col gap-3 md:flex-[2] md:flex-row lg:gap-4">
      <section className={PANEL}>
        <div className="mb-[clamp(0.25rem,1dvh,0.75rem)] flex items-baseline justify-between gap-2">
          <h2 className="font-medium">Tasks created</h2>
          <span className="text-xs text-muted">{totalTasksCreated} total</span>
        </div>
        <div className={PLOT}>
          {tasksCreated.length === 0 ? (
            <div className="grid h-full place-items-center text-xs text-muted">
              No daily data in this range.
            </div>
          ) : (
            <div className="absolute inset-0 flex items-end gap-0.5 border-b border-foreground/15 sm:gap-1">
              {tasksCreated.map(({ date, count }) => (
                <div
                  key={date}
                  title={`${formatCalendarDate(date)} (${date}): ${count} ${count === 1 ? 'task' : 'tasks'}`}
                  className="flex h-full min-w-0 flex-1 items-end"
                >
                  <div
                    className={`w-full rounded-t ${count > 0 ? 'bg-primary' : 'bg-foreground/10'}`}
                    style={{
                      height: count > 0 ? `${Math.max(4, (count / maxTasksCreated) * 100)}%` : '2px',
                    }}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="mt-2 flex justify-between text-xs text-muted md:[@media(max-height:680px)]:mt-0.5">
          <span>{rangeFromLabel}</span>
          <span>{rangeToLabel}</span>
        </div>
      </section>

      <section className={PANEL}>
        <div className="mb-[clamp(0.25rem,1dvh,0.75rem)] flex items-baseline justify-between gap-2">
          <h2 className="font-medium">Messages sent</h2>
          <span className="text-xs text-muted">{totalMessages} total</span>
        </div>
        <div className={PLOT}>
          {messagePoints.length === 0 ? (
            <div className="grid h-full place-items-center text-xs text-muted">
              No workspace messages in this range.
            </div>
          ) : (
            <svg
              className="absolute inset-0 size-full overflow-visible"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              role="img"
              aria-label={`Daily workspace messages sent, total ${totalMessages}`}
            >
              {[20, 45, 70, 95].map((y) => (
                <line
                  key={y}
                  x1="0"
                  x2="100"
                  y1={y}
                  y2={y}
                  className="stroke-foreground/20"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {messagePoints.length === 1 ? (
                <circle
                  cx={messagePoints[0].x}
                  cy={messagePoints[0].y}
                  r="2.5"
                  className="fill-info"
                />
              ) : (
                <polyline
                  points={messagePoints.map(({ x, y }) => `${x},${y}`).join(' ')}
                  className="fill-none stroke-info"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>
          )}
        </div>
        <div className="mt-2 flex justify-between text-xs text-muted md:[@media(max-height:680px)]:mt-0.5">
          <span>{rangeFromLabel}</span>
          <span>{rangeToLabel}</span>
        </div>
      </section>

      <section className={PANEL}>
        <h2 className="mb-[clamp(0.25rem,1dvh,0.75rem)] font-medium">Tasks by status</h2>
        <div className="grid flex-1 place-items-center">
          {totalStatusTasks === 0 ? (
            <div className="flex flex-col items-center justify-center py-4 text-center">
              <div className="grid size-20 place-items-center rounded-full border-4 border-foreground/15 text-sm text-muted">
                0
              </div>
              <p className="mt-2 text-xs text-muted">No tasks yet</p>
            </div>
          ) : (
            <div
              className="grid aspect-square w-full max-w-[clamp(4rem,16dvh,11rem)] place-items-center rounded-full md:[@media(max-height:760px)]:max-w-[clamp(3rem,10dvh,5.5rem)]"
              style={{
                background: `conic-gradient(var(--color-primary) ${toDoEnd}%, var(--color-info) 0 ${inProgressEnd}%, var(--color-emerald-400) 0)`,
              }}
              role="img"
              aria-label={`Tasks by status: ${todoCount} to do, ${inProgressCount} in progress, ${doneCount} done`}
            >
              <div className="grid size-[62%] place-items-center rounded-full bg-surface text-center">
                <span className="text-lg leading-none font-semibold">{totalStatusTasks}</span>
              </div>
            </div>
          )}
        </div>
        <ul
          className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted md:[@media(max-height:680px)]:mt-0.5"
          role="list"
        >
          {statusBreakdown.map(({ label, count, color }) => (
            <li key={label} className="flex items-center gap-1.5">
              <span className={`size-2 rounded-full ${color}`} aria-hidden="true" />
              {label} · {count}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
