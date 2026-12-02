/** Pengingat jatuh tempo dari subledger SQLite; browser-only notes tetap dibaca sebagai arsip demo. */
import { Link } from 'react-router'
import { FiAlertCircle, FiBell, FiCalendar, FiCheckCircle } from 'react-icons/fi'
import Button from '../../components/atoms/Button.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import InsightCard from '../../components/molecules/InsightCard.jsx'
import { useAsyncData } from '../../hooks/useAsyncData.js'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { formatRupiah } from '../../utils/formatters.js'

const legacyKinds = {
  invoice: { label: 'Invoice lama', to: '/tools/legacy/invoice' },
  bills: { label: 'Tagihan lama', to: '/tools/legacy/bills' },
  receivable: { label: 'Piutang lama', to: '/tools/legacy/receivable' },
  payable: { label: 'Utang lama', to: '/tools/legacy/payable' },
}

function localISO(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function windowDates() {
  const today = new Date()
  const cutoff = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7)
  return { today: localISO(today), cutoff: localISO(cutoff) }
}

function readLegacyReminders(cutoff) {
  const reminders = []
  for (const [kind, meta] of Object.entries(legacyKinds)) {
    try {
      const records = JSON.parse(localStorage.getItem(`accupro.records.${kind}`) || '[]')
      if (!Array.isArray(records)) continue
      for (const record of records) {
        if (record && !record.paid && record.due && record.due <= cutoff) {
          reminders.push({ ...record, kind, label: meta.label, to: meta.to, outstanding: record.amount })
        }
      }
    } catch { /* Arsip browser yang rusak tidak menghalangi pengingat SQLite. */ }
  }
  return reminders.sort((a, b) => a.due.localeCompare(b.due) || String(a.id).localeCompare(String(b.id)))
}

async function loadReminders() {
  const { today, cutoff } = windowDates()
  if (!isRealBackend()) return { source: 'browser', items: readLegacyReminders(cutoff) }

  const [receivables, payables] = await Promise.all([
    callBackend('get_open_items', { kind: 'AR', as_of: today }),
    callBackend('get_open_items', { kind: 'AP', as_of: today }),
  ])
  const items = [
    ...(receivables.items ?? []).map(item => ({ ...item, kind: 'AR', label: 'Invoice / Piutang', to: '/invoice' })),
    ...(payables.items ?? []).map(item => ({ ...item, kind: 'AP', label: 'Tagihan / Utang', to: '/bills' })),
  ].filter(item => item.outstanding > 0 && item.due_date <= cutoff)
    .map(item => ({ ...item, due: item.due_date, note: `Sisa ${formatRupiah(item.outstanding)} dari ${formatRupiah(item.amount)}` }))
    .sort((a, b) => a.due.localeCompare(b.due) || a.party.localeCompare(b.party))
  return { source: 'sqlite', items }
}

export default function NotificationsPage() {
  const { data, isLoading, error, refresh } = useAsyncData(loadReminders)
  const items = data?.items ?? []
  const connected = data?.source === 'sqlite'
  const totalOutstanding = items.reduce((sum, item) => sum + (item.outstanding ?? item.amount ?? 0), 0)

  return <div className="space-y-4">
    <PageHeader art eyebrow="Pengingat pembayaran" title="Jatuh tempo" subtitle="Tagihan yang jatuh tempo dalam 7 hari atau sudah lewat." />
    {error && <div role="alert" className="flex items-center justify-between gap-3 rounded-xl bg-red-50 p-3 text-sm text-red-700"><span><FiAlertCircle className="mr-1 inline" aria-hidden />Pengingat belum bisa dimuat. Coba lagi.</span><Button size="sm" variant="secondary" onClick={refresh}>Coba lagi</Button></div>}
    {isLoading ? <div aria-busy="true" className="grid grid-cols-2 gap-3"><Skeleton className="h-28 rounded-2xl" /><Skeleton className="h-28 rounded-2xl" /></div> : <>
      <div className="grid grid-cols-2 gap-3">
        <InsightCard icon={FiBell} label="Perlu diperhatikan" value={items.length} detail="Jatuh tempo ≤ 7 hari" tone="amber" />
        <InsightCard icon={FiCalendar} label="Total nominal" value={formatRupiah(totalOutstanding)} detail={connected ? 'Sisa tagihan pembukuan' : 'Catatan lama'} tone="blue" />
      </div>
      <p className="text-xs text-slate-500">{connected ? 'Pengingat berasal dari invoice dan tagihan yang juga dipakai pada jurnal serta laporan.' : 'Pratinjau ini hanya menampilkan catatan lama; transaksi baru dicatat di aplikasi pembukuan.'} Pengingat otomatis ke layar HP belum tersedia.</p>
      {items.length ? <ul className="space-y-2">{items.map(item => <li key={`${item.kind}-${item.id}`} className="rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex justify-between gap-2"><p className="min-w-0 truncate text-sm font-semibold">{item.label} · {item.party}</p><span className="shrink-0 text-sm tabular-nums">{formatRupiah(item.outstanding ?? item.amount)}</span></div>
        <p className="text-xs text-slate-500">{item.note || item.description || ''}{item.note || item.description ? ' · ' : ''}{item.due}</p>
        <Link to={item.to} className="text-xs font-semibold text-blue-600 hover:underline">Buka {item.label} →</Link>
      </li>)}</ul> : <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500"><FiCheckCircle className="mx-auto mb-2 h-7 w-7 text-emerald-500" aria-hidden />Belum ada catatan yang jatuh tempo.</div>}
    </>}
  </div>
}
