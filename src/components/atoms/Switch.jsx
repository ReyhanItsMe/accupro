import { useId } from 'react'

/** Toggle AccuPro (bukan checkbox bawaan WebView). */
export default function Switch({ label, checked, onChange, disabled }) {
  const id = useId()
  return <div className="flex items-center justify-between gap-3 py-1">
    <span id={id} className="text-sm text-slate-700">{label}</span>
    <button type="button" role="switch" aria-checked={checked} aria-labelledby={id} disabled={disabled}
      onClick={() => onChange?.(!checked)}
      className={`relative h-7 w-12 shrink-0 cursor-pointer rounded-full transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-50 ${checked ? 'bg-blue-600' : 'bg-slate-300'}`}>
      <span className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${checked ? 'translate-x-5' : ''}`} />
    </button>
  </div>
}
