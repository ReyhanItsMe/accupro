import { Children, isValidElement, useId, useRef, useState } from 'react'
import { FiCheck, FiChevronDown, FiSearch } from 'react-icons/fi'
import Overlay from './Overlay.jsx'

/** Mengonversi option / optgroup agar API Select lama tetap berlaku tanpa menampilkan native select. */
function readOptions(children, group = '') {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement(child)) return []
    if (child.type === 'optgroup') return readOptions(child.props.children, child.props.label)
    if (child.type !== 'option') return []
    return [{ value: String(child.props.value ?? ''), label: Children.toArray(child.props.children).join(''), group, disabled: child.props.disabled }]
  })
}

/** Dropdown AccuPro berbentuk bottom sheet ber-search. Nilai & event onChange kompatibel dengan pemakai lama. */
export default function Select({ label, id, name, value, onChange, error, className = '', children, disabled, ...props }) {
  const generatedId = useId()
  const selectId = id ?? name ?? generatedId
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const searchRef = useRef(null)
  const options = readOptions(children)
  const selected = options.find((option) => option.value === String(value ?? ''))
  const filtered = options.filter((option) => `${option.label} ${option.group}`.toLocaleLowerCase('id-ID').includes(search.toLocaleLowerCase('id-ID')))
  function close() { setOpen(false); setSearch('') }
  function choose(option) { if (!option.disabled) { onChange?.({ target: { value: option.value, name } }); close() } }
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      {label && <label id={`${selectId}-label`} className="text-sm font-medium text-slate-700">{label}</label>}
      <button id={selectId} type="button" disabled={disabled} onClick={() => setOpen(true)}
        aria-label={props['aria-label'] ?? label ?? 'Pilih opsi'} aria-labelledby={label ? `${selectId}-label ${selectId}` : undefined}
        aria-haspopup="dialog" aria-expanded={open} aria-invalid={error ? true : undefined}
        className={`flex h-11 w-full min-w-0 cursor-pointer items-center gap-2 rounded-xl border bg-white px-3 text-left text-sm transition-[border-color,box-shadow] hover:border-blue-400 focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-100 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${error ? 'border-red-400' : 'border-slate-300'}`}>
        <span className={`min-w-0 flex-1 truncate ${selected?.value ? 'text-slate-900' : 'text-slate-400'}`}>{selected?.label || 'Pilih…'}</span>
        <FiChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {error && <p className="text-xs text-red-600">{error}</p>}
      {open && <Overlay title={label ?? props['aria-label'] ?? 'Pilih opsi'} onClose={close} initialFocusRef={searchRef}>
        <div className="relative mb-3"><FiSearch className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" aria-hidden />
          <input ref={searchRef} type="text" value={search} onChange={event => setSearch(event.target.value)} placeholder="Cari pilihan…" aria-label="Cari pilihan"
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pr-3 pl-9 text-base focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none" />
        </div>
        <div className="space-y-1" role="group" aria-label="Pilihan">
          {filtered.length === 0 && <p className="py-5 text-center text-sm text-slate-500">Tidak ada pilihan</p>}
          {filtered.map((option, index) => <div key={`${option.group}-${option.value}-${index}`}>
            {option.group && (index === 0 || filtered[index - 1].group !== option.group) && <p className="px-3 pt-3 pb-1 text-[11px] font-bold tracking-wider text-slate-400 uppercase">{option.group}</p>}
            <button type="button" disabled={option.disabled} onClick={() => choose(option)} aria-current={selected?.value === option.value ? 'true' : undefined}
              className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none disabled:opacity-40 ${selected?.value === option.value ? 'bg-blue-50 font-semibold text-blue-700' : 'text-slate-700 hover:bg-slate-50'}`}>
              <span>{option.label}</span>{selected?.value === option.value && <FiCheck className="h-4 w-4 shrink-0" aria-hidden />}
            </button>
          </div>)}
        </div>
      </Overlay>}
    </div>
  )
}
