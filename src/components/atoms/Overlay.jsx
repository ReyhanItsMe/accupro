import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { FiX } from 'react-icons/fi'
import { useBackAction } from '../../context/backActionStack.js'

/** Bottom sheet di ponsel, dialog di layar lebar; fokus, Escape, dan scroll halaman dikelola di sini. */
export default function Overlay({ title, onClose, children, initialFocusRef, footer, maxWidth = 'max-w-md' }) {
  const headingId = useId()
  const panelRef = useRef(null)
  const closeRef = useRef(null)
  const closeRefCurrent = useRef(onClose)
  useEffect(() => { closeRefCurrent.current = onClose }, [onClose])
  useBackAction(() => closeRefCurrent.current(), true)

  useEffect(() => {
    const previous = document.activeElement
    const oldOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const frame = requestAnimationFrame(() => (initialFocusRef?.current ?? closeRef.current)?.focus())
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeRefCurrent.current()
      }
      if (event.key !== 'Tab') return
      const focusable = [...panelRef.current.querySelectorAll('button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')]
      const first = focusable[0]
      const last = focusable.at(-1)
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = oldOverflow
      previous?.focus?.()
    }
  }, [initialFocusRef])

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center pb-[var(--app-safe-bottom)] sm:items-center sm:p-4" role="presentation">
      <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px] animate-fade-in" onClick={onClose} aria-hidden="true" />
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={headingId}
        className={`relative flex max-h-[min(85dvh,720px)] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl animate-pop-spring sm:rounded-2xl ${maxWidth}`}>
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <h2 id={headingId} className="min-w-0 truncate text-base font-bold text-slate-900">{title}</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Tutup"
            className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none active:scale-95">
            <FiX className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">{children}</div>
        {footer && <div className="border-t border-slate-100 px-4 py-3 pb-3">{footer}</div>}
      </div>
    </div>, document.body,
  )
}
