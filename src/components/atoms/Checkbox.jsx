import { FiCheck } from 'react-icons/fi'

/** Custom AccuPro checkbox skin; keep the native input's keyboard and screen-reader semantics. */
export default function Checkbox({ id, checked, onChange, disabled = false }) {
  return <>
    <input id={id} type="checkbox" checked={checked} onChange={onChange} disabled={disabled}
      className="peer sr-only" />
    <span aria-hidden="true"
      className="grid h-5 w-5 shrink-0 place-items-center rounded-md border border-slate-300 bg-white text-white shadow-sm transition-colors peer-checked:border-blue-600 peer-checked:bg-blue-600 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-300 peer-focus-visible:ring-offset-2 peer-disabled:cursor-not-allowed peer-disabled:opacity-50">
      <FiCheck className="h-3.5 w-3.5" strokeWidth={3} />
    </span>
  </>
}
