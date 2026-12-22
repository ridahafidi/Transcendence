export function ProgressBar({ value, label }: { value: number; label: string }) {
  const numeric = Number(value)
  const percent = Number.isFinite(numeric) ? Math.min(100, Math.max(0, Math.round(numeric))) : 0

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className="h-1.5 overflow-hidden rounded-full bg-foreground/5"
    >
      <div
        className="h-full rounded-full bg-primary transition-[width] duration-300"
        style={{ width: `${percent}%` }}
      />
    </div>
  )
}
