import { useEffect, useState } from 'react'

/** Mengembalikan true bila media query cocok. Dipakai untuk layout yang berbeda di layar lebar (sidebar tetap). */
export function useMediaQuery(query) {
  const supported = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  const [matches, setMatches] = useState(() => (supported ? window.matchMedia(query).matches : false))

  useEffect(() => {
    if (!supported) return undefined
    const mql = window.matchMedia(query)
    const onChange = () => setMatches(mql.matches)
    onChange()
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [query, supported])

  return matches
}

/** Breakpoint sidebar tetap: sama dengan Tailwind `lg` (1024 px). */
export const DOCKED_SIDEBAR_QUERY = '(min-width: 64rem)'
