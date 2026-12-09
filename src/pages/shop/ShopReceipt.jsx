import { formatRupiah } from '../../utils/formatters.js'
import { METHOD_LABEL, formatTime } from './shopUtils.js'

/** Rincian transaksi kasir. Tampil di layar setelah bayar dan di riwayat. */
export default function ShopReceipt({ sale }) {
  const voided = sale.status === 'VOID'
  return (
    <article aria-label={`Struk ${sale.number}`} className="space-y-3 rounded-2xl bg-white p-4 text-sm shadow-sm">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-dashed border-slate-200 pb-3">
        <div>
          <p data-selectable="true" className="font-mono text-xs font-semibold text-slate-700">{sale.number}</p>
          <p className="text-xs text-slate-500">{formatTime(sale.created_at)}</p>
        </div>
        {voided && <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">DIBATALKAN</span>}
      </header>
      <ul className="space-y-2">
        {sale.lines.map((line, i) => (
          <li key={i} className="flex items-start justify-between gap-3">
            <span className="min-w-0">
              <span className="block truncate font-medium text-slate-800">{line.product_name}</span>
              <span className="text-xs text-slate-500">{line.quantity} x {formatRupiah(line.unit_price)}{line.discount > 0 ? ` (diskon ${formatRupiah(line.discount)})` : ''}</span>
            </span>
            <strong className="shrink-0 tabular-nums">{formatRupiah(line.net)}</strong>
          </li>
        ))}
      </ul>
      <dl className="space-y-1 border-t border-dashed border-slate-200 pt-3 text-xs">
        <div className="flex justify-between"><dt className="text-slate-500">Subtotal</dt><dd className="tabular-nums">{formatRupiah(sale.subtotal)}</dd></div>
        {sale.discount > 0 && <div className="flex justify-between"><dt className="text-slate-500">Diskon</dt><dd className="tabular-nums">-{formatRupiah(sale.discount)}</dd></div>}
        <div className="flex justify-between text-sm font-bold"><dt>Total</dt><dd className="tabular-nums">{formatRupiah(sale.total)}</dd></div>
        {sale.payments.map((p, i) => (
          <div key={i} className="flex justify-between"><dt className="text-slate-500">{METHOD_LABEL[p.method] ?? p.method}</dt><dd className="tabular-nums">{formatRupiah(p.amount)}</dd></div>
        ))}
        {sale.change > 0 && <div className="flex justify-between"><dt className="text-slate-500">Kembalian</dt><dd className="tabular-nums">{formatRupiah(sale.change)}</dd></div>}
      </dl>
      {voided && <p className="rounded-xl bg-red-50 p-3 text-xs text-red-700">Alasan pembatalan: {sale.void_reason}</p>}
    </article>
  )
}
