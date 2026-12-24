'use client'

import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

/**
 * The sheet that slides up on a phone — «Mehr» on both sides of the product.
 *
 * It owns what every such sheet must get right and none should re-implement:
 * focus moves in on open and back to the opener on close, Escape and a tap
 * outside close it, and the page behind does not scroll. Rendered only while
 * open, so nothing hidden is reachable by keyboard.
 */
export function BottomSheet({
  id,
  open,
  onClose,
  title,
  closeLabel,
  children,
}: {
  id: string
  open: boolean
  onClose: () => void
  title: string
  closeLabel: string
  children: React.ReactNode
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onCloseRef.current()
    }
    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
      opener?.focus?.()
    }
  }, [open])

  if (!open) return null

  return (
    <>
      <div className="scrim z-50 lg:hidden" onClick={onClose} aria-hidden="true" />
      <div
        id={id}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="bottom-sheet lg:hidden"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between bg-ui-elevated/95 px-5 py-2 backdrop-blur">
          <p className="text-lg font-semibold tracking-heading">{title}</p>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="btn-icon -me-2"
            aria-label={closeLabel}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="px-3 pb-3">{children}</div>
      </div>
    </>
  )
}
