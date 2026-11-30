/** Gabungan beberapa atom — kartu ringkasan angka (saldo, pemasukan, pengeluaran). */

const toneClasses = {
  default: 'bg-blue-50 text-blue-600',
  income: 'bg-emerald-50 text-emerald-600',
  expense: 'bg-red-50 text-red-600',
}

export default function StatCard({ label, value, hint, icon: Icon, tone = 'default' }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</p>
        {Icon && (
          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${toneClasses[tone] ?? toneClasses.default}`}>
            <Icon className="h-4 w-4" aria-hidden />
          </span>
        )}
      </div>
      <p className="mt-2 text-xl font-bold text-slate-900 tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </article>
  )
}
