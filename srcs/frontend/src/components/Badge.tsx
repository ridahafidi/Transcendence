import type { ReactNode } from 'react'

const BADGE_COLORS = {
  neutral: 'text-muted',
  accent: 'text-primary',
  success: 'text-success',
  danger: 'text-danger',
}

export function Badge({ tone = 'neutral', children }: { tone?: keyof typeof BADGE_COLORS; children: ReactNode }) {
  return <span className={`inline-block w-fit rounded-full bg-foreground/5 px-2.5 py-1 text-xs ${BADGE_COLORS[tone]}`}>{children}</span>
}
