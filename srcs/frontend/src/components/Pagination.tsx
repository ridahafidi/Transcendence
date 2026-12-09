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
