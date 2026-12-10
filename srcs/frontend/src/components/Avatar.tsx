import { useState } from 'react'

export function Avatar({
  initials,
  src,
  color = 'bg-danger',
  badgeColor,
  large = false,
  className = '',
}: {
  initials: string
  src?: string
  color?: string
  badgeColor?: string
  large?: boolean
  className?: string
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const showImage = Boolean(src && failedSrc !== src)

  return (
    <span
      aria-hidden="true"
      style={badgeColor ? { backgroundColor: badgeColor } : undefined}
      className={`inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold text-background ${large ? 'size-24 text-2xl' : 'size-8 text-xs'} ${badgeColor ? '' : color} ${className}`.trim()}
    >
      {showImage ? (
        <img
          src={src}
          alt=""
          className="size-full object-cover"
          onError={() => setFailedSrc(src ?? null)}
        />
      ) : (
        initials
      )}
    </span>
  )
}
