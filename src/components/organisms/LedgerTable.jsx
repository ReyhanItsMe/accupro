/**
 * Daftar riwayat transaksi & buku besar.
 * Menerima daftar jurnal, lalu "diratakan" menjadi satu baris per baris jurnal.
 *
 * STUB: tampilan sederhana. Menyusul: filter akun / periode, saldo berjalan, dan mode "buku besar" per akun.
 */
import { FiTrash2 } from 'react-icons/fi'
import { formatDate, formatRupiah } from '../../utils/formatters.js'

/** Jurnal → baris ledger: { id, date, description, debit, credit } */
function toLedgerRows(journals) {
  return journals.flatMap((journal) =>
    journal.lines.map((line, index) => ({
      id: `${journal.id}-${index}`,
      date: journal.date,
      description: `${journal.description} · ${line.accountName}`,
      accountCode: line.accountCode,
      debit: line.debit || 0,
      credit: line.credit || 0,
      journal,
      firstLine: index === 0,
      lineCount: journal.lines.length,
    })),
  )
}

export default function LedgerTable({ journals = [], onTrash }) {
  const rows = toLedgerRows(journals)
  if (rows.length === 0) return null

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs tracking-wide text-slate-500 uppercase">
          <tr>
            <th className="px-4 py-2.5 font-medium">Tanggal</th>
            <th className="px-4 py-2.5 font-medium">Keterangan</th>
            <th className="px-4 py-2.5 text-right font-medium">Debit</th>
            <th className="px-4 py-2.5 text-right font-medium">Kredit</th>
            {onTrash && <th className="px-2 py-2.5 text-center font-medium">Aksi</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr key={row.id} className="transition-colors hover:bg-slate-50">
              <td className="px-4 py-2.5 whitespace-nowrap text-slate-500">{formatDate(row.date)}</td>
              <td className="px-4 py-2.5">
                <p className="font-medium text-slate-900">{row.description}</p>
                <p className="text-xs text-slate-500">{row.id}</p>
              </td>
              <td className="px-4 py-2.5 text-right whitespace-nowrap tabular-nums">
                {row.debit ? formatRupiah(row.debit) : '-'}
              </td>
              <td className="px-4 py-2.5 text-right whitespace-nowrap tabular-nums">
                {row.credit ? formatRupiah(row.credit) : '-'}
              </td>
              {onTrash && row.firstLine && <td rowSpan={row.lineCount} className="px-2 py-2.5 text-center align-middle">
                <button type="button" onClick={() => onTrash(row.journal)} aria-label={`Pindahkan jurnal ${row.journal.referenceNo || row.journal.id.slice(0, 8)} ke Sampah`} className="inline-flex items-center gap-1 rounded-lg px-2 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:outline-none">
                  <FiTrash2 aria-hidden /> Sampah
                </button>
              </td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
