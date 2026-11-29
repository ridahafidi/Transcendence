import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Modal } from '../../components/DesignComponents'
import { activityInRange, DASHBOARD_METRICS } from './dashboard-preview-data'
import type { ActivityDay, DateRange } from './dashboard-preview-data'

const CONTROL = 'rounded-md border border-foreground/15 bg-foreground/5 px-3 py-2 text-sm scheme-dark'
const PRIMARY = 'cursor-pointer rounded-md bg-primary px-4 py-2 text-sm font-medium text-background'

export default function DashboardExport({ days, currentRange }: { days: ActivityDay[]; currentRange: DateRange }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [range, setRange] = useState(currentRange)
  const [report, setReport] = useState<DateRange>()
  const [preparing, setPreparing] = useState(false)
  const earliest = days[0].date
  const latest = days[days.length - 1].date
  const reportDays = report ? activityInRange(days, report) : []

  function exportReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!range.from || !range.to || range.from > range.to) return
    setReport(range)
    setPreparing(true)

    // Give React a paint before the browser captures the printable report.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      dialog.current?.close()
      setPreparing(false)
      window.print()
    }))
  }

  return (
    <>
      <button type="button" className={`${CONTROL} cursor-pointer hover:bg-foreground/10 print:hidden`} onClick={() => {
        setRange(currentRange)
        dialog.current?.showModal()
      }}>Export to PDF</button>

      <Modal ref={dialog} aria-labelledby="dashboard-export-title" onCancel={(event) => {
        if (preparing) event.preventDefault()
      }}>
        {preparing ? (
          <div className="grid gap-3 text-center" role="status">
            <h2 id="dashboard-export-title" className="text-xl font-semibold">Exporting…</h2>
            <p className="text-sm text-muted">Preparing your dashboard report.</p>
            <progress className="h-2 w-full accent-primary" aria-label="Preparing dashboard report" />
          </div>
        ) : (
          <form className="grid gap-3" onSubmit={exportReport}>
            <h2 id="dashboard-export-title" className="text-xl font-semibold">Export data</h2>
            <p className="text-sm text-muted">Choose a date range, then select Save as PDF in the print dialog.</p>
            <label className="grid gap-1 text-sm">From
              <input type="date" required min={earliest} max={range.to || latest} value={range.from} onChange={(event) => setRange({ ...range, from: event.target.value })} className={CONTROL} />
            </label>
            <label className="grid gap-1 text-sm">To
              <input type="date" required min={range.from || earliest} max={latest} value={range.to} onChange={(event) => setRange({ ...range, to: event.target.value })} className={CONTROL} />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={`${CONTROL} cursor-pointer`} onClick={() => dialog.current?.close()}>Cancel</button>
              <button type="submit" className={PRIMARY}>Export</button>
            </div>
          </form>
        )}
      </Modal>

      {report && (
        <section className="hidden space-y-3 text-black print:block" aria-label="Dashboard PDF report">
          <h2 className="text-2xl font-semibold">Nexa Dashboard Report</h2>
          <p>{report.from} to {report.to} · Sample data</p>
          <dl className="grid grid-cols-4 gap-3 text-sm">
            {DASHBOARD_METRICS.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b"><th>Date</th><th>Team activity</th><th>Tasks completed</th></tr></thead>
            <tbody>
              {reportDays.map(({ date, activity, completed }) => (
                <tr key={date} className="break-inside-avoid border-b"><td>{date}</td><td>{activity}</td><td>{completed}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  )
}
