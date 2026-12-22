import type { SelectHTMLAttributes } from 'react'

export function Select({ className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`rounded-md border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm scheme-light [&>option]:bg-white [&>option]:text-black ${className}`} {...props} />
}
