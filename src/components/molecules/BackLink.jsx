import { Link } from 'react-router'
import { FiArrowLeft } from 'react-icons/fi'

/** Baris kembali di atas kartu judul; jangan diletakkan sejajar di samping hero. */
export default function BackLink({ to, label }) {
  return <Link to={to} className="group inline-flex min-h-10 max-w-full items-center gap-2 rounded-full border border-blue-100 bg-white/90 px-3 text-xs font-semibold text-slate-600 shadow-sm transition-[background-color,color,transform] hover:-translate-x-0.5 hover:bg-blue-50 hover:text-blue-700 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none">
    <FiArrowLeft className="h-4 w-4 shrink-0 transition-transform group-hover:-translate-x-0.5" aria-hidden />
    <span className="truncate">{label}</span>
  </Link>
}
