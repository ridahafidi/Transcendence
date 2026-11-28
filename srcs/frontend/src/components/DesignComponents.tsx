import type {
  DialogHTMLAttributes,
  HTMLAttributes,
  ReactNode,
  Ref,
  SelectHTMLAttributes,
  TableHTMLAttributes,
} from 'react'

export function Card({ className = '', ...props }: HTMLAttributes<HTMLElement>) {
  return <section className={`min-w-0 rounded-lg border border-foreground/10 bg-surface p-4 ${className}`} {...props} />
}

export function Select({ className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`rounded-md border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm scheme-light [&>option]:bg-white [&>option]:text-black ${className}`} {...props} />
}

export function Modal({ ref, className = '', ...props }: DialogHTMLAttributes<HTMLDialogElement> & { ref?: Ref<HTMLDialogElement> }) {
  return <dialog ref={ref} className={`m-auto w-11/12 max-w-md rounded-xl border border-foreground/15 bg-surface p-5 text-foreground backdrop:bg-black/60 ${className}`} {...props} />
}

export function Avatar({ initials, src, color = 'bg-danger', large = false }: {
  initials: string
  src?: string
  color?: string
  large?: boolean
}) {
  return (
    <span aria-hidden="true" className={`inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold text-background ${large ? 'size-24 text-2xl' : 'size-8 text-xs'} ${color}`}>
      {src ? <img src={src} alt="" className="size-full object-cover" /> : initials}
    </span>
  )
}

const BADGE_COLORS = {
  neutral: 'text-muted',
  accent: 'text-primary',
  success: 'text-success',
  danger: 'text-danger',
}

export function Badge({ tone = 'neutral', children }: { tone?: keyof typeof BADGE_COLORS; children: ReactNode }) {
  return <span className={`inline-block w-fit rounded-full bg-foreground/5 px-2.5 py-1 text-xs ${BADGE_COLORS[tone]}`}>{children}</span>
}

export function Tabs<T extends string>({ label, options, value, onChange }: {
  label: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div className="flex flex-wrap gap-x-4 border-b border-foreground/15" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option} type="button" aria-pressed={option === value} onClick={() => onChange(option)}
          className="cursor-pointer border-b-2 border-transparent py-2 text-sm text-muted hover:text-foreground aria-pressed:border-primary aria-pressed:text-primary">
          {option}
        </button>
      ))}
    </div>
  )
}

export function Pagination({ page, pageCount, onChange }: {
  page: number
  pageCount: number
  onChange: (page: number) => void
}) {
  if (pageCount < 2) return null
  const control = 'cursor-pointer rounded-md border border-foreground/15 bg-foreground/5 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50'
  return (
    <nav className="flex flex-wrap items-center justify-end gap-2 text-sm" aria-label="Pagination">
      <button type="button" className={control} disabled={page === 0} onClick={() => onChange(page - 1)}>Previous</button>
      <span className="text-muted" aria-live="polite">{page + 1} / {pageCount}</span>
      <button type="button" className={control} disabled={page >= pageCount - 1} onClick={() => onChange(page + 1)}>Next</button>
    </nav>
  )
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  const percent = Math.min(100, Math.max(0, value))
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={percent} className="h-1.5 overflow-hidden rounded-full bg-foreground/5">
      <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
    </div>
  )
}

export function DataTable({ className = '', ...props }: TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="overflow-x-auto">
      <table className={`w-full text-left text-sm ${className}`} {...props} />
    </div>
  )
}

export function Toast({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-foreground/10 border-l-2 border-l-success bg-background px-3 py-2 text-sm text-foreground" role="status">{children}</p>
}

export function Dropdown({ className = '', ...props }: HTMLAttributes<HTMLElement>) {
  return <section className={`rounded-xl border border-foreground/15 bg-background p-4 shadow-xl ${className}`} {...props} />
}
