import type { HTMLAttributes } from 'react'

export function Dropdown({ className = '', ...props }: HTMLAttributes<HTMLElement>) {
  return <section className={`rounded-xl border border-foreground/15 bg-background p-4 shadow-xl ${className}`} {...props} />
}
