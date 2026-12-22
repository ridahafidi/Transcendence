import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'

export function ResponsiveContent({ children, footer }: {
  children: ReactNode
  footer?: ReactNode
}) {
  const content = useRef<HTMLDivElement>(null)
  const footerSlot = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const element = content.current
    const footerElement = footerSlot.current
    if (!element) return

    const desktop = window.matchMedia('(min-width: 48rem)')

    function fitContent() {
      if (!element) return
      element.style.removeProperty('--content-scale')
      if (!desktop.matches) return

      const bounds = element.getBoundingClientRect()
      const top = bounds.top + window.scrollY
      const footerHeight = footerElement?.getBoundingClientRect().height ?? 0
      const availableHeight = window.innerHeight - top - footerHeight
      const naturalHeight = Math.max(bounds.height, element.scrollHeight)

      if (availableHeight > 0 && naturalHeight > availableHeight) {
        // Leave room for rounding across the scaled rows and gaps.
        const scale = Math.max(1, availableHeight - 8) / naturalHeight
        element.style.setProperty('--content-scale', String(scale))
      }
    }

    const observer = new ResizeObserver(fitContent)
    observer.observe(element)
    if (footerElement) observer.observe(footerElement)
    window.addEventListener('resize', fitContent)
    fitContent()

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', fitContent)
      element.style.removeProperty('--content-scale')
    }
  }, [])

  return (
    <>
      <div ref={content} className="flex min-w-0 flex-1 flex-col md:[zoom:var(--content-scale,1)] print:block print:[zoom:1]">
        {children}
      </div>
      {footer && <div ref={footerSlot} className="shrink-0">{footer}</div>}
    </>
  )
}
