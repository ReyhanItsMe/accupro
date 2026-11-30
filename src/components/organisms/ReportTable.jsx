/** Tabel sederhana & konsisten untuk laporan: kolom kiri (label) + kolom angka rata kanan. */
import { formatRupiah } from '../../utils/formatters.js'

/**
 * @param {string} caption judul kecil (cth. "ASET")
 * @param {Array<{ label: string, amount: number, muted?: boolean }>} rows
 * @param {{ label: string, amount: number }} [total] baris total dengan garis atas
 * @param {boolean} [negativeAsDanger] tampilkan angka negatif berwarna merah
 */
export default function ReportTable({ caption, rows, total, negativeAsDanger = false }) {
  return (
    <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
      {caption && (
        <p className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
          {caption}
        </p>
      )}
      <table className="w-full text-sm">
        <tbody className="divide-y divide-slate-100">
          {rows.length === 0 && (
            <tr>
              <td colSpan={2} className="px-4 py-4 text-center text-slate-400">
                Tidak ada data
              </td>
            </tr>
          )}
          {rows.map((row, index) => (
            <tr key={`${row.label}-${index}`}>
              <td className={`px-4 py-2.5 ${row.muted ? 'text-slate-500' : 'text-slate-800'}`}>{row.label}</td>
              <td
                className={`px-4 py-2.5 text-right tabular-nums ${
                  negativeAsDanger && row.amount < 0 ? 'text-red-600' : 'text-slate-900'
                }`}
              >
                {formatRupiah(row.amount)}
              </td>
            </tr>
          ))}
          {total && (
            <tr className="border-t-2 border-slate-200 bg-slate-50/60 font-semibold">
              <td className="px-4 py-2.5">{total.label}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{formatRupiah(total.amount)}</td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  )
}
