/** Ikon (?) kecil di bawah judul form. Tombolnya membuka penjelasan isi, cara mengisi, dan fungsi form. */
import { useId, useState } from 'react'
import { Link } from 'react-router'
import { FORM_HELP_BY_ID } from '../../pages/help/formHelpContent.js'

export function FormHelpPanel({ entry }) {
  return <div className="space-y-3 text-sm leading-relaxed text-slate-700">
    <section>
      <h4 className="font-semibold text-slate-900">Isi form</h4>
      <p>{entry.isi}</p>
    </section>
    <section>
      <h4 className="font-semibold text-slate-900">Cara mengisi</h4>
      <ol className="list-decimal space-y-1 pl-5">{entry.cara.map(step => <li key={step}>{step}</li>)}</ol>
    </section>
    <section>
      <h4 className="font-semibold text-slate-900">Fungsinya</h4>
      <p>{entry.fungsi}</p>
    </section>
  </div>
}

export default function FormHelp({ id, className = '' }) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const entry = FORM_HELP_BY_ID[id]
  if (!entry) return null
  return <div className={`mt-1 basis-full w-full ${className}`}>
    <button
      type="button"
      aria-expanded={open}
      aria-controls={panelId}
      onClick={() => setOpen(value => !value)}
      className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full px-2 py-1 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none"
    >
      <span aria-hidden className="grid h-5 w-5 place-items-center rounded-full border border-blue-300 bg-white text-[11px] font-bold text-blue-700">?</span>
      {open ? 'Tutup penjelasan' : 'Apa isi dan cara mengisi form ini?'}
    </button>
    {open && <div id={panelId} role="region" aria-label={`Penjelasan ${entry.title}`} className="mt-2 rounded-2xl border border-blue-100 bg-blue-50/60 p-4">
      <h3 className="mb-3 text-sm font-bold text-slate-900">{entry.title}</h3>
      <FormHelpPanel entry={entry} />
      <Link to={`/help#form-${id}`} className="mt-3 inline-flex min-h-9 items-center text-xs font-semibold text-blue-700 underline-offset-2 hover:underline">Lihat di Pusat Bantuan</Link>
    </div>}
  </div>
}
