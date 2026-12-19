import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type Props = {
  open: boolean
  onClose: () => void
  /** Имя панели для диктора, например «Слово recognize». */
  label: string
  children: ReactNode
}

/**
 * Панель снизу поверх затемнения (GlossPopup, подтверждения). Закрывается по Escape,
 * по тапу на затемнение и скрытой кнопкой «Закрыть» для VoiceOver; фокус переходит
 * в панель и возвращается туда, откуда её открыли.
 */
export function Sheet({ open, onClose, label, children }: Props) {
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      opener?.focus()
    }
  }, [open])

  if (!open) return null
  return createPortal(
    <div className="sheet-root">
      <div className="sheet-backdrop" data-testid="sheet-backdrop" onClick={onClose} />
      <div ref={panelRef} className="sheet" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
        <div className="sheet-grab" aria-hidden="true" />
        {children}
        <button type="button" className="vh-focusable" onClick={onClose}>
          Закрыть
        </button>
      </div>
    </div>,
    document.body,
  )
}
