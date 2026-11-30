/** Gabungan beberapa atom — satu baris daftar jurnal (dipakai di Dashboard & JournalList). */
import { FiChevronRight } from 'react-icons/fi'
import { formatDate, formatRupiah } from '../../utils/formatters.js'

export default function JournalRowItem({ journal, onClick }) {
  const totalDebit = journal.lines.reduce((sum, line) => sum + (line.debit || 0), 0)

  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 active:bg-slate-100"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-slate-900">{journal.description}</p>
          <p className="text-xs text-slate-500">
            {journal.id} · {formatDate(journal.date)}
          </p>
        </div>
        <span className="text-sm font-semibold text-slate-900 tabular-nums">
          {formatRupiah(totalDebit)}
        </span>
        <FiChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
      </button>
    </li>
  )
}
