/**
 * Deretan angka ringkas dalam satu panel. Sel dipisah garis tipis (gap 1px di atas latar),
 * bukan kartu terpisah. Angka pertama dianggap utama dan ditampilkan lebih besar.
 * `items`: [{ label, value, detail? }]
 */
export default function StatStrip({ items }) {
  return <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-slate-200/80 ring-1 ring-slate-200/80 sm:grid-cols-4">
    {items.map((item, index) => <div key={item.label} className="min-w-0 bg-white p-4">
      <dt className="truncate text-xs font-medium text-slate-500">{item.label}</dt>
      <dd className={`mt-1 break-words font-bold tracking-tight tabular-nums text-slate-900 ${index === 0 ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'}`}>{item.value}</dd>
      {item.detail && <dd className="mt-0.5 truncate text-[11px] text-slate-500">{item.detail}</dd>}
    </div>)}
  </dl>
}
