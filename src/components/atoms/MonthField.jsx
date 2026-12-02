import { useId, useState } from 'react'
import { FiCalendar, FiChevronDown, FiChevronLeft, FiChevronRight } from 'react-icons/fi'
import Overlay from './Overlay.jsx'

const pad = value => String(value).padStart(2, '0')
const MONTHS = Array.from({ length: 12 }, (_, index) =>
  new Intl.DateTimeFormat('id-ID', { month: 'long' }).format(new Date(2020, index, 1)),
)
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/
const normalizeMonth = value => monthPattern.test(value ?? '') ? value : ''
const monthFromDate = value => /^\d{4}-\d{2}/.test(value ?? '') ? value.slice(0, 7) : ''
const monthValue = (year, month) => `${year}-${pad(month + 1)}`
const currentMonth = () => {
  const now = new Date()
  return monthValue(now.getFullYear(), now.getMonth())
}
const displayMonth = value => {
  if (!monthPattern.test(value ?? '')) return ''
  const [year, month] = value.split('-').map(Number)
  return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1))
}

/** Pemilih bulan/tahun AccuPro; memakai dialog bermerek, bukan month picker sistem WebView. */
export default function MonthField({ label, id, name, value, onChange, error, hint, min, max, disabled, className = '' }) {
  const generatedId = useId()
  const fieldId = id ?? name ?? generatedId
  const selectedValue = normalizeMonth(value)
  const minMonth = monthFromDate(min)
  const maxMonth = monthFromDate(max)
  const [open, setOpen] = useState(false)
  const [chooseYear, setChooseYear] = useState(false)
  const [draft, setDraft] = useState('')
  const [yearPage, setYearPage] = useState(2016)
  const [draftYear, draftMonth] = (normalizeMonth(draft) || currentMonth()).split('-').map(Number)

  function inRange(candidate) {
    return (!minMonth || candidate >= minMonth) && (!maxMonth || candidate <= maxMonth)
  }

  function initialMonth() {
    const today = currentMonth()
    if (minMonth && today < minMonth) return minMonth
    if (maxMonth && today > maxMonth) return maxMonth
    return today
  }

  function openPicker() {
    const start = selectedValue || initialMonth()
    const [year] = start.split('-').map(Number)
    setDraft(start)
    setYearPage(Math.max(1900, Math.floor(year / 12) * 12))
    setChooseYear(false)
    setOpen(true)
  }

  function closePicker() {
    setOpen(false)
    setChooseYear(false)
  }

  function emit(nextValue) {
    onChange?.({ target: { value: nextValue, name } })
    closePicker()
  }

  function shiftYear(amount) {
    const nextYear = Math.min(2099, Math.max(1900, draftYear + amount))
    setDraft(monthValue(nextYear, draftMonth - 1))
  }

  function pickYear(year) {
    setDraft(monthValue(year, draftMonth - 1))
    setChooseYear(false)
  }

  return <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
    {label && <label id={`${fieldId}-label`} className="text-sm font-medium text-slate-700">{label}</label>}
    <button id={fieldId} type="button" disabled={disabled} onClick={openPicker}
      aria-haspopup="dialog" aria-expanded={open} aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
      aria-labelledby={label ? `${fieldId}-label ${fieldId}` : undefined} aria-label={!label ? 'Pilih bulan' : undefined}
      className={`flex h-11 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-xl border bg-white px-3 text-left text-base transition-[border-color,box-shadow] hover:border-blue-400 focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-100 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm ${error ? 'border-red-400' : 'border-slate-300'}`}>
      <span className={selectedValue ? 'truncate text-slate-900' : 'truncate text-slate-400'}>{displayMonth(selectedValue) || 'Pilih bulan'}</span>
      <FiCalendar className="h-4 w-4 shrink-0 text-blue-600" aria-hidden />
    </button>
    {error ? <p id={`${fieldId}-error`} className="text-xs text-red-600">{error}</p> : hint ? <p id={`${fieldId}-hint`} className="text-xs text-slate-500">{hint}</p> : null}

    {open && <Overlay title={label || 'Pilih bulan'} onClose={closePicker} footer={<div className="flex items-center justify-between gap-2">
      <button type="button" disabled={!selectedValue} onClick={() => emit('')} className="min-h-11 cursor-pointer rounded-xl px-3 text-sm font-semibold text-slate-500 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40">Hapus</button>
      <div className="flex gap-2">
        <button type="button" onClick={closePicker} className="min-h-11 cursor-pointer rounded-xl px-3 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100">Batal</button>
        <button type="button" disabled={!inRange(draft)} onClick={() => emit(draft)} className="min-h-11 cursor-pointer rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40">Setel</button>
      </div>
    </div>}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <button type="button" onClick={() => chooseYear ? setYearPage(Math.max(1900, yearPage - 12)) : shiftYear(-1)} aria-label={chooseYear ? '12 tahun sebelumnya' : 'Tahun sebelumnya'}
          className="grid h-11 w-11 cursor-pointer place-items-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none"><FiChevronLeft aria-hidden /></button>
        <button type="button" onClick={() => { setYearPage(Math.max(1900, Math.floor(draftYear / 12) * 12)); setChooseYear(value => !value) }} aria-expanded={chooseYear}
          className="inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none">{chooseYear ? `${yearPage}–${Math.min(yearPage + 11, 2099)}` : draftYear}<FiChevronDown className={`h-4 w-4 text-blue-600 transition-transform ${chooseYear ? 'rotate-180' : ''}`} aria-hidden /></button>
        <button type="button" onClick={() => chooseYear ? setYearPage(Math.min(2088, yearPage + 12)) : shiftYear(1)} aria-label={chooseYear ? '12 tahun berikutnya' : 'Tahun berikutnya'}
          className="grid h-11 w-11 cursor-pointer place-items-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none"><FiChevronRight aria-hidden /></button>
      </div>
      {chooseYear ? <div className="grid grid-cols-3 gap-2" role="group" aria-label="Pilih tahun">
        {Array.from({ length: 12 }, (_, index) => yearPage + index).filter(year => year <= 2099).map(year => {
          const enabled = Array.from({ length: 12 }, (_, month) => inRange(monthValue(year, month))).some(Boolean)
          return <button type="button" key={year} disabled={!enabled} aria-pressed={draftYear === year} onClick={() => pickYear(year)}
            className={`min-h-12 cursor-pointer rounded-xl text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-35 ${draftYear === year ? 'bg-blue-600 text-white' : 'bg-slate-50 text-slate-700 hover:bg-blue-50'}`}>{year}</button>
        })}
      </div> : <div className="grid grid-cols-3 gap-2" role="group" aria-label={`Pilih bulan tahun ${draftYear}`}>
        {MONTHS.map((month, index) => {
          const candidate = monthValue(draftYear, index)
          const active = draftMonth === index + 1
          return <button type="button" key={month} disabled={!inRange(candidate)} aria-pressed={active} onClick={() => setDraft(candidate)}
            className={`min-h-12 cursor-pointer rounded-xl px-2 text-sm font-medium capitalize transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-35 ${active ? 'bg-blue-600 text-white' : 'bg-slate-50 text-slate-700 hover:bg-blue-50'}`}>{month}</button>
        })}
      </div>}
    </Overlay>}
  </div>
}
