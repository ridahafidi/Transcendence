import type { HTMLAttributes } from 'react'

export function Card({ className = '', ...props }: HTMLAttributes<HTMLElement>) {
  return <section className={`min-w-0 rounded-lg border border-foreground/10 bg-surface p-4 ${className}`} {...props} />
}
