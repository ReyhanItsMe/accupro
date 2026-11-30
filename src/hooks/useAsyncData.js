/**
 * Mengambil data asinkron dengan state loading (untuk skeleton) & error.
 *
 * - fetcher dipanggil sekali saat mount, dan lagi setiap kali refresh() dipanggil.
 * - minDelay: skeleton ditampilan minimal selama ini agar tidak "berkedip" saat data instan.
 * - fetcher disimpan di ref agar identitas fungsi tidak memicu fetch ulang.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

export function useAsyncData(fetcher, { minDelay = 300 } = {}) {
  const [state, setState] = useState({ data: null, isLoading: true, error: null })
  const [nonce, setNonce] = useState(0)
  const fetcherRef = useRef(fetcher)
  const minDelayRef = useRef(minDelay)

  useEffect(() => {
    fetcherRef.current = fetcher
    minDelayRef.current = minDelay
  }, [fetcher, minDelay])

  useEffect(() => {
    let cancelled = false
    let timer
    const started = performance.now()

    Promise.resolve()
      .then(() => fetcherRef.current())
      .then((data) => {
        const wait = Math.max(0, minDelayRef.current - (performance.now() - started))
        timer = setTimeout(() => {
          if (!cancelled) setState({ data, isLoading: false, error: null })
        }, wait)
      })
      .catch((error) => {
        if (!cancelled) setState({ data: null, isLoading: false, error })
      })

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [nonce])

  const refresh = useCallback(() => {
    setState((prev) => ({ ...prev, isLoading: true, error: null }))
    setNonce((n) => n + 1)
  }, [])

  return { ...state, refresh }
}
