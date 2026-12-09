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
