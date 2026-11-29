import { useState } from 'react'
import AppShell from '../components/AppShell'
import { Badge } from '../components/Badge'
import { Card } from '../components/Card'
import { DashboardCharts } from '../features/dashboard/DashboardCharts'
import DashboardExport from '../features/dashboard/DashboardExport'
import {
  activityInRange, createDashboardActivity, DASHBOARD_METRICS, dateBefore, MY_TASKS, RECENT_ACTIVITY,
} from '../features/dashboard/dashboard-preview-data'

const PERIODS = [3, 30, 90] as const
const CONTROL = 'rounded-md border border-foreground/15 bg-foreground/5 px-3 py-1.5 text-sm scheme-dark'

export default function Dashboard() {
  const [data] = useState(createDashboardActivity)
  const [period, setPeriod] = useState<number | 'custom'>(3)
  const today = data[data.length - 1].date
  const earliest = data[0].date
  const [customFrom, setCustomFrom] = useState(dateBefore(today, 2))
  const [customTo, setCustomTo] = useState(today)
  const range = period === 'custom'
    ? { from: customFrom || earliest, to: customTo || today }
    : { from: dateBefore(today, period - 1), to: today }
  const selected = activityInRange(data, range)
  const bucketSize = Math.max(1, Math.ceil(selected.length / 7))
  const points = Array.from({ length: Math.ceil(selected.length / bucketSize) }, (_, index) => {
    const bucket = selected.slice(index * bucketSize, (index + 1) * bucketSize)
    return {
      label: bucket[0].date,
      activity: bucket.reduce((sum, day) => sum + day.activity, 0),
      completed: bucket.reduce((sum, day) => sum + day.completed, 0),
    }
  })

  return (
    <AppShell activePage="/dashboard" search={
      <form action="/friends" className="w-full max-w-sm">
        <input type="search" name="q" required aria-label="Find a user" placeholder="Search people…" className={`w-full ${CONTROL} placeholder:text-muted`} />
      </form>
    }>
      <main className="flex flex-1 flex-col gap-3 px-4 py-4 sm:px-7 print:block print:p-0">
        <header className="flex flex-wrap items-center justify-between gap-2 print:block">
          <div className="print:hidden">
            <h1 className="text-2xl leading-tight font-semibold uppercase">Dashboard</h1>
            <p className="text-sm text-muted">Company health at a glance · Sample data</p>
          </div>
          <DashboardExport days={data} currentRange={range} />
        </header>

        <div className="flex flex-wrap justify-center gap-2 print:hidden" role="group" aria-label="Dashboard date range">
          {PERIODS.map((days) => (
            <button type="button" key={days} aria-pressed={period === days} onClick={() => setPeriod(days)} className={`${CONTROL} cursor-pointer aria-pressed:bg-primary aria-pressed:text-background`}>{days} days</button>
          ))}
          <button type="button" aria-pressed={period === 'custom'} onClick={() => setPeriod('custom')} className={`${CONTROL} cursor-pointer aria-pressed:bg-primary aria-pressed:text-background`}>Custom</button>
          {period === 'custom' && (
            <div className="flex flex-wrap gap-2">
              <input type="date" aria-label="Dashboard start date" min={earliest} max={customTo || today} value={customFrom} onChange={(event) => setCustomFrom(event.target.value)} className={CONTROL} />
              <input type="date" aria-label="Dashboard end date" min={customFrom || earliest} max={today} value={customTo} onChange={(event) => setCustomTo(event.target.value)} className={CONTROL} />
            </div>
          )}
        </div>

        <div className="grid flex-1 content-start gap-3 print:hidden">
          <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {DASHBOARD_METRICS.map(({ label, value, detail }) => (
              <div key={label} className="min-w-0 rounded-lg border border-foreground/10 bg-surface px-3 py-2">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="text-xl leading-tight">{value}</dd>
                <dd className={label === 'Overdue' ? 'text-xs text-danger' : 'text-xs text-muted'}>{detail}</dd>
              </div>
            ))}
          </dl>

          {points.length > 0
            ? <DashboardCharts points={points} active={128} completed={342} />
            : <Card role="status">No activity in this date range.</Card>}

          <div className="grid gap-3 md:grid-cols-2">
            <Card className="!p-3">
              <h2 className="mb-2 font-medium">Recent activity</h2>
              <ul className="list-disc space-y-1 pl-4 text-sm marker:text-primary">
                {RECENT_ACTIVITY.map((event) => <li key={event}>{event}</li>)}
              </ul>
            </Card>
            <Card className="!p-3">
              <h2 className="mb-2 font-medium">My tasks</h2>
              <ul className="grid gap-1 text-sm" role="list">
                {MY_TASKS.map(({ name, status, due }) => (
                  <li key={name} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="mr-auto">{name}</span>
                    <Badge tone={status === 'Done' ? 'success' : status === 'In progress' ? 'accent' : 'neutral'}>{status}</Badge>
                    <span className="text-xs text-muted">Due {due}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      </main>
    </AppShell>
  )
}
