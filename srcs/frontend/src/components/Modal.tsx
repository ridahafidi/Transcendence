import type { DialogHTMLAttributes, Ref } from 'react'

export function Modal({ ref, className = '', ...props }: DialogHTMLAttributes<HTMLDialogElement> & { ref?: Ref<HTMLDialogElement> }) {
  return <dialog ref={ref} className={`m-auto w-11/12 max-w-md rounded-xl border border-foreground/15 bg-surface p-5 text-foreground backdrop:bg-black/60 ${className}`} {...props} />
}
