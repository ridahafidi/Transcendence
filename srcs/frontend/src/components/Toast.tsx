import type { ReactNode } from 'react'

export function Toast({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-foreground/10 border-l-2 border-l-success bg-background px-3 py-2 text-sm text-foreground" role="status">{children}</p>
}
