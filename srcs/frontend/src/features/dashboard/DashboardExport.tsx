import { useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { parseApiError } from '@/features/auth/api/auth.api'
import { dashboardApi } from './api/dashboard.api'
import type { DashboardQueryParams, DashboardResponse } from './types/dashboard.types'

const CONTROL =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-foreground/15 bg-foreground/5 px-3 py-1.5 text-sm hover:bg-foreground/10 disabled:cursor-not-allowed disabled:opacity-50'

export default function DashboardExport({
  query,
  dashboard,
  workspaceLabel,
  disabled,
  onError,
  onExported,
}: {
  query: DashboardQueryParams
  dashboard: DashboardResponse | null
  workspaceLabel: string
  disabled?: boolean
  onError?: (message: string) => void
  onExported?: (filename: string) => void
}) {
  const [isExporting, setIsExporting] = useState(false)

  async function handleExportCsv() {
    if (isExporting || disabled) return
    setIsExporting(true)
    try {
      const filename = await dashboardApi.exportDashboardCsv(query, dashboard?.dateRange)
      onExported?.(filename)
    } catch (err) {
      const message = err instanceof Error && !('isAxiosError' in err)
        ? err.message
        : parseApiError(err).message
      onError?.(message)
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <button
          type="button"
          disabled={disabled || isExporting}
          onClick={() => void handleExportCsv()}
          className={CONTROL}
        >
          <Download className="size-4" aria-hidden="true" />
          {isExporting ? 'Exporting…' : 'Export CSV'}
        </button>
        <button
          type="button"
          disabled={!dashboard}
          onClick={() => window.print()}
          className={CONTROL}
          aria-label="Print dashboard report"
        >
          <Printer className="size-4" aria-hidden="true" />
          Print
        </button>
      </div>

      {dashboard && (
        <section className="hidden space-y-4 text-black print:block" aria-label="Dashboard printable report">
          <div>
            <h2 className="text-2xl font-semibold">Nexa Dashboard Report</h2>
            <p className="text-sm">
              {workspaceLabel} · {dashboard.dateRange.from} to {dashboard.dateRange.to}
            </p>
          </div>

          <dl className="grid grid-cols-4 gap-3 text-sm">
            <div>
              <dt className="font-medium">Active tasks</dt>
              <dd>{dashboard.summary.activeTasks}</dd>
            </div>
            <div>
              <dt className="font-medium">My completed tasks</dt>
              <dd>{dashboard.summary.completedTasks}</dd>
            </div>
            <div>
              <dt className="font-medium">Online members</dt>
              <dd>
                {dashboard.summary.totalMembers === 0
                  ? 'No workspaces yet'
                  : `${dashboard.summary.onlineMembers} / ${dashboard.summary.totalMembers}`}
              </dd>
            </div>
            <div>
              <dt className="font-medium">Overdue tasks</dt>
              <dd>{dashboard.summary.overdueTasks}</dd>
            </div>
          </dl>

          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b">
                <th>Date</th>
                <th>Tasks created</th>
                <th>Messages sent</th>
              </tr>
            </thead>
            <tbody>
              {dashboard.tasksCreated.map((day, index) => (
                <tr key={day.date} className="break-inside-avoid border-b">
                  <td>{day.date}</td>
                  <td>{day.count}</td>
                  <td>{dashboard.messagesSent[index]?.count ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  )
}
