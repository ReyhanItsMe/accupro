import DateField from './DateField.jsx'
import MonthField from './MonthField.jsx'
import TimeField from './TimeField.jsx'

/** Input teks/numerik bermerek; pemilih tanggal dan bulan memakai dialog AccuPro, bukan picker WebView. */
export default function Input({ label, id, name, error, hint, className = '', type = 'text', min, max, step, onChange, ...props }) {
  const inputId = id ?? name
  if (type === 'date') {
    return <DateField label={label} id={id} name={name} error={error} min={min} max={max} onChange={onChange} {...props} />
  }
  if (type === 'month') {
    return <MonthField label={label} id={id} name={name} error={error} hint={hint} min={min} max={max} className={className} onChange={onChange} {...props} />
  }
  if (type === 'time') {
    return <TimeField label={label} id={id} name={name} error={error} className={className} onChange={onChange} {...props} />
  }
  // Jangan pakai type=number: spinner & validasi bubble WebView tidak bisa distyling konsisten.
  const numeric = type === 'number'
  function handleChange(event) {
    if (!numeric) { onChange?.(event); return }
    const normalized = event.target.value.replace(',', '.')
    const allowNegative = min === undefined || Number(min) < 0
    const pattern = allowNegative ? /^-?\d*(?:\.\d*)?$/ : /^\d*(?:\.\d*)?$/
    if (!pattern.test(normalized) || (step === '1' && normalized.includes('.'))) return
    event.target.value = normalized
    onChange?.(event)
  }
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {label && <label htmlFor={inputId} className="text-sm font-medium text-slate-700">{label}</label>}
      <input id={inputId} name={name} type={numeric ? 'text' : type}
        inputMode={numeric ? (step === '1' ? 'numeric' : 'decimal') : undefined}
        onChange={handleChange}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
        className={[
          'h-11 w-full min-w-0 rounded-xl border bg-white px-3 text-base text-slate-900 placeholder:text-slate-400 sm:text-sm',
          'transition-[border-color,box-shadow] focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none',
          numeric ? 'tabular-nums' : '', error ? 'border-red-400' : 'border-slate-300', className,
        ].join(' ')} {...props} />
      {error ? <p id={`${inputId}-error`} className="text-xs text-red-600">{error}</p> : hint ? <p id={`${inputId}-hint`} className="text-xs text-slate-500">{hint}</p> : null}
    </div>
  )
}
