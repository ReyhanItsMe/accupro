import { FiArrowUpRight } from 'react-icons/fi'

const palette = {
  blue: 'bg-blue-50 text-blue-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  violet: 'bg-violet-50 text-violet-700',
  amber: 'bg-amber-50 text-amber-700',
  rose: 'bg-rose-50 text-rose-700',
}
/** Kartu ringkasan lintas halaman; animasi kecil tanpa mengorbankan reduced-motion. */
export default function InsightCard({ icon: Icon = FiArrowUpRight, label, value, detail, tone = 'blue' }) {
  return <div className="group min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 p-4 shadow-sm shadow-blue-900/5 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-900/8">
    <span className={`grid h-10 w-10 place-items-center rounded-xl ${palette[tone] ?? palette.blue}`}><Icon className="h-5 w-5 transition-transform duration-200 group-hover:-translate-y-0.5" aria-hidden /></span>
    <p className="mt-3 truncate text-xs font-medium text-slate-500">{label}</p>
    <p className="mt-1 text-[clamp(0.85rem,4vw,1.125rem)] leading-snug font-bold tracking-tight tabular-nums break-words text-slate-900">{value}</p>
    {detail && <p className="mt-1 truncate text-[11px] text-slate-500">{detail}</p>}
  </div>
}
