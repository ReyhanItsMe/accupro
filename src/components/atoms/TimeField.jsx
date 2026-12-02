import { useId, useState } from 'react'
import { FiClock } from 'react-icons/fi'
import Overlay from './Overlay.jsx'

const hours = Array.from({ length: 24 }, (_, value) => String(value).padStart(2, '0'))
const minutes = Array.from({ length: 60 }, (_, value) => String(value).padStart(2, '0'))
const isTime = value => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value ?? '')
const initialTime = value => isTime(value) ? value : '09:00'

/** AccuPro 24-hour time selector; no WebView/Android native time-picker sheet. */
export default function TimeField({ label, id, name, value, onChange, error, disabled, className = '' }) {
  const generatedId = useId()
  const fieldId = id ?? name ?? generatedId
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(() => initialTime(value))
  const [hour, minute] = initialTime(draft).split(':')

  function openPicker() {
    setDraft(initialTime(value))
    setOpen(true)
  }

  function setPart(part, next) {
    setDraft(current => {
      const [currentHour, currentMinute] = initialTime(current).split(':')
      return part === 'hour' ? `${next}:${currentMinute}` : `${currentHour}:${next}`
    })
  }

  function commit() {
    onChange?.({ target: { value: draft, name } })
    setOpen(false)
  }

  return <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
    {label && <label id={`${fieldId}-label`} className="text-sm font-medium text-slate-700">{label}</label>}
    <button id={fieldId} type="button" disabled={disabled} onClick={openPicker} aria-haspopup="dialog" aria-expanded={open}
      aria-labelledby={label ? `${fieldId}-label ${fieldId}` : undefined} aria-label={!label ? 'Pilih jam' : undefined}
      aria-invalid={error ? true : undefined} aria-describedby={error ? `${fieldId}-error` : undefined}
      className={`flex h-11 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-xl border bg-white px-3 text-left text-sm transition-colors hover:border-blue-400 focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-100 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${error ? 'border-red-400' : 'border-slate-300'}`}>
      <span className={isTime(value) ? 'text-slate-900 tabular-nums' : 'text-slate-400'}>{isTime(value) ? value : 'Pilih jam'}</span>
      <FiClock className="h-4 w-4 shrink-0 text-blue-600" aria-hidden />
    </button>
    {error && <p id={`${fieldId}-error`} className="text-xs text-red-600">{error}</p>}

    {open && <Overlay title={label || 'Pilih jam'} onClose={() => setOpen(false)} footer={<div className="flex justify-end gap-2">
      <button type="button" onClick={() => setOpen(false)} className="min-h-11 cursor-pointer rounded-xl px-4 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100">Batal</button>
      <button type="button" disabled={!isTime(draft)} onClick={commit} className="min-h-11 cursor-pointer rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40">Setel jam</button>
    </div>}>
      <p className="mb-4 text-sm text-slate-600">Pilih jam dalam format 24 jam.</p>
      <div className="grid grid-cols-2 gap-3">
        <section aria-label="Jam">
          <h3 className="mb-2 text-center text-xs font-semibold uppercase tracking-wide text-slate-500">Jam</h3>
          <div className="grid max-h-56 grid-cols-3 gap-1 overflow-y-auto rounded-xl bg-slate-50 p-1" role="group" aria-label="Pilih jam">
            {hours.map(item => <button key={item} type="button" aria-pressed={hour === item} onClick={() => setPart('hour', item)}
              className={`min-h-10 cursor-pointer rounded-lg text-sm font-semibold tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none ${hour === item ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-blue-100'}`}>{item}</button>)}
          </div>
        </section>
        <section aria-label="Menit">
          <h3 className="mb-2 text-center text-xs font-semibold uppercase tracking-wide text-slate-500">Menit</h3>
          <div className="grid max-h-56 grid-cols-3 gap-1 overflow-y-auto rounded-xl bg-slate-50 p-1" role="group" aria-label="Pilih menit">
            {minutes.map(item => <button key={item} type="button" aria-pressed={minute === item} onClick={() => setPart('minute', item)}
              className={`min-h-10 cursor-pointer rounded-lg text-sm font-semibold tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none ${minute === item ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-blue-100'}`}>{item}</button>)}
          </div>
        </section>
      </div>
    </Overlay>}
  </div>
}
