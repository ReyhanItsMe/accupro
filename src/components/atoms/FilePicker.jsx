import { useRef } from 'react'
import { FiUpload } from 'react-icons/fi'

/** Tombol unggah bermerek; input file disembunyikan. Pemilihan berkas/kamera tetap milik OS (izin perangkat). */
export default function FilePicker({ label, onChange, accept, capture, disabled, className = '' }) {
  const ref = useRef(null)
  return <>
    <button type="button" disabled={disabled} onClick={() => ref.current?.click()}
      className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 transition-colors hover:border-blue-400 hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}>
      <FiUpload aria-hidden /> {label}
    </button>
    <input ref={ref} type="file" accept={accept} capture={capture} tabIndex={-1} aria-hidden="true" className="sr-only"
      onChange={event => { onChange?.(event.target.files?.[0] ?? null); event.target.value = '' }} />
  </>
}
