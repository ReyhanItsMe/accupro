import { useEffect, useRef } from 'react'

/** Ruang aman di bawah header (sticky) dan di atas FloatingBar, supaya form tidak tertutup keduanya. */
export const REVEAL_TOP_GAP = 88
export const REVEAL_BOTTOM_GAP = 104

/**
 * Gulir ke form saat dibuka (mis. tombol Edit/Ubah) bila form belum terlihat di layar.
 * Form yang sudah terlihat tidak digulir. Reduced motion dihormati.
 * `key` dipakai untuk menggulir lagi saat yang diedit berganti (mis. akun lain).
 */
export function useRevealOnOpen(open, key = null) {
  const ref = useRef(null)
  useEffect(() => {
    const node = ref.current
    if (!open || !node) return undefined
    const frame = requestAnimationFrame(() => {
      const { top, bottom } = node.getBoundingClientRect()
      const hidden = top < REVEAL_TOP_GAP || bottom > window.innerHeight - REVEAL_BOTTOM_GAP
      if (!hidden) return
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      window.scrollTo({ top: window.scrollY + top - REVEAL_TOP_GAP, left: 0, behavior: reduce ? 'auto' : 'smooth' })
    })
    return () => cancelAnimationFrame(frame)
  }, [open, key])
  return ref
}
