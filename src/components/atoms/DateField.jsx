import { useId, useState } from 'react'
import { FiCalendar, FiChevronLeft, FiChevronRight } from 'react-icons/fi'
import Overlay from './Overlay.jsx'

const pad = n => String(n).padStart(2, '0')
function isoOf(y, m, d) { return `${y}-${pad(m + 1)}-${pad(d)}` }
function today() { const d = new Date(); return isoOf(d.getFullYear(), d.getMonth(), d.getDate()) }
function titleFor(y, m) { return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date(y, m, 1)) }
function displayFor(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return ''
  const [y, m, d] = value.split('-').map(Number)
  return `${pad(d)} ${new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(new Date(y, m - 1, 1))} ${y}`
}

/** Pemilih tanggal kustom dengan kalender Sen–Min; value tetap ISO agar API lama kompatibel. */
export default function DateField({ label, id, name, value, onChange, error, min, max, disabled }) {
  const generatedId = useId()
  const fieldId = id ?? name ?? generatedId
  const [open, setOpen] = useState(false)
  const [chooseMonth, setChooseMonth] = useState(false)
  const [month, setMonth] = useState(() => (value || today()).slice(0, 7))
  const [y, m] = month.split('-').map(Number)
  const firstOffset = (new Date(y, m - 1, 1).getDay() + 6) % 7
  const days = new Date(y, m, 0).getDate()
  function openPicker() { setMonth((value || today()).slice(0, 7)); setChooseMonth(false); setOpen(true) }
  function shift(amount) { const d = new Date(y + (chooseMonth ? amount : 0), m - 1 + (chooseMonth ? 0 : amount), 1); setMonth(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`) }
  function choose(iso) { onChange?.({ target: { value: iso, name } }); setOpen(false) }
  const inRange = iso => (!min || iso >= min) && (!max || iso <= max)
  const currentDay = today()
  return <div className="flex min-w-0 flex-col gap-1">
    {label && <label id={`${fieldId}-label`} className="text-sm font-medium text-slate-700">{label}</label>}
    <button id={fieldId} type="button" disabled={disabled} onClick={openPicker} aria-haspopup="dialog" aria-expanded={open}
      aria-labelledby={label ? `${fieldId}-label ${fieldId}` : undefined} aria-label={!label ? 'Pilih tanggal' : undefined} aria-invalid={error ? true : undefined}
      className={`flex h-11 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-xl border bg-white px-3 text-left text-sm transition-colors hover:border-blue-400 focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-100 focus-visible:outline-none disabled:opacity-50 ${error ? 'border-red-400' : 'border-slate-300'}`}>
      <span className={value ? 'truncate text-slate-900' : 'truncate text-slate-400'}>{displayFor(value) || 'Pilih tanggal'}</span><FiCalendar className="h-4 w-4 shrink-0 text-blue-600" aria-hidden />
    </button>
    {error && <p className="text-xs text-red-600">{error}</p>}
    {open && <Overlay title={label || 'Pilih tanggal'} onClose={() => setOpen(false)} footer={<button type="button" disabled={!inRange(currentDay)} onClick={() => choose(currentDay)} className="h-11 w-full cursor-pointer rounded-xl bg-blue-50 text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-40">Hari ini</button>}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <button type="button" onClick={() => shift(-1)} aria-label={chooseMonth ? "Tahun sebelumnya" : "Bulan sebelumnya"} className="grid h-11 w-11 cursor-pointer place-items-center rounded-xl hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none"><FiChevronLeft aria-hidden /></button>
        <button type="button" onClick={() => setChooseMonth(!chooseMonth)} aria-label="Pilih bulan dan tahun" aria-expanded={chooseMonth} className="min-h-11 rounded-xl px-2 text-sm font-semibold capitalize hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none">{chooseMonth ? y : titleFor(y, m - 1)} <span className="text-blue-600">⌄</span></button>
        <button type="button" onClick={() => shift(1)} aria-label={chooseMonth ? "Tahun berikutnya" : "Bulan berikutnya"} className="grid h-11 w-11 cursor-pointer place-items-center rounded-xl hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none"><FiChevronRight aria-hidden /></button>
      </div>
      {chooseMonth ? <div className="grid grid-cols-3 gap-2" aria-label={`Bulan tahun ${y}`}>
        {Array.from({ length: 12 }, (_, i) => <button type="button" key={i}
          onClick={() => { setMonth(`${y}-${pad(i + 1)}`); setChooseMonth(false) }}
          className={`min-h-11 cursor-pointer rounded-xl text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none ${m === i + 1 ? 'bg-blue-600 text-white' : 'bg-slate-50 hover:bg-blue-50'}`}>
          {new Intl.DateTimeFormat('id-ID', { month: 'long' }).format(new Date(y, i, 1))}
        </button>)}
      </div> : <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(day => <span key={day} className="py-2 font-semibold text-slate-400">{day}</span>)}
        {Array.from({ length: firstOffset }, (_, i) => <span key={`pad-${i}`} />)}
        {Array.from({ length: days }, (_, i) => { const iso = isoOf(y, m - 1, i + 1); return <button type="button" key={iso} disabled={!inRange(iso)} onClick={() => choose(iso)}
          aria-label={new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(y, m - 1, i + 1))} aria-pressed={value === iso}
          className={`grid h-11 cursor-pointer place-items-center rounded-xl transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-30 ${value === iso ? 'bg-blue-600 font-semibold text-white' : iso === currentDay ? 'bg-blue-50 font-semibold text-blue-700' : 'hover:bg-slate-100'}`}>{i + 1}</button> })}
      </div>}
    </Overlay>}
  </div>
}
