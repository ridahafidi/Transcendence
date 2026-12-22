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
