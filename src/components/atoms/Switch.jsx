import { useId } from 'react'

/** AccuPro switch skin with the native checkbox semantics retained for accessibility. */
export default function Switch({ id, checked, onChange, disabled = false, label }) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  return <>
    <input id={inputId} type="checkbox" role="switch" aria-label={label} checked={checked} onChange={onChange} disabled={disabled}
      className="peer sr-only" />
    <span aria-hidden="true"
      className="relative h-6 w-11 shrink-0 rounded-full bg-slate-300 transition-colors after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-blue-600 peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-300 peer-focus-visible:ring-offset-2 peer-disabled:cursor-not-allowed peer-disabled:opacity-50" />
  </>
}
