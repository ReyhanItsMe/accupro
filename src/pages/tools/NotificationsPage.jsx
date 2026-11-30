/** Notifikasi lokal: tagihan/piutang/utang/invoice jatuh tempo (tanpa push/permission). */
import { Link } from 'react-router'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import InsightCard from '../../components/molecules/InsightCard.jsx'
import { FiBell, FiCalendar, FiCheckCircle } from 'react-icons/fi'
import { formatRupiah } from '../../utils/formatters.js'

const kinds = {invoice:'Invoice',bills:'Tagihan',receivable:'Piutang',payable:'Hutang'}
function getDue() {
  const today = new Date(); const due = new Date(today.getFullYear(),today.getMonth(),today.getDate()+7); const cutoff = `${due.getFullYear()}-${String(due.getMonth()+1).padStart(2,'0')}-${String(due.getDate()).padStart(2,'0')}`
  const results = []
  for (const [kind,label] of Object.entries(kinds)) {
    try { const items = JSON.parse(localStorage.getItem(`accupro.records.${kind}`) || '[]'); if (Array.isArray(items)) for (const item of items) if (!item.paid && item.due && item.due <= cutoff) results.push({ ...item,kind,label }) } catch { /* data lokal belum valid */ }
  }
  return results.sort((a,b)=>a.due.localeCompare(b.due))
}
export default function NotificationsPage() {
  const items = getDue()
  return <div className="space-y-4"><PageHeader art eyebrow="Pengingat lokal" title="Notifikasi" subtitle="Jatuh tempo dalam 7 hari ke depan atau sudah lewat." />
    <div className="grid grid-cols-2 gap-3"><InsightCard icon={FiBell} label="Perlu diperhatikan" value={items.length} detail="Jatuh tempo ≤ 7 hari" tone="amber" /><InsightCard icon={FiCalendar} label="Total nominal" value={formatRupiah(items.reduce((sum,item)=>sum+item.amount,0))} detail="Dari catatan lokal" tone="blue" /></div>
    <p className="text-xs text-slate-500">Ringkasan lokal saat halaman dibuka. Belum ada notifikasi push atau pengingat otomatis.</p>
    {items.length ? <ul className="space-y-2">{items.map(item => <li key={`${item.kind}-${item.id}`} className="rounded-xl border border-slate-200 bg-white p-3"><div className="flex justify-between gap-2"><p className="min-w-0 truncate text-sm font-semibold">{item.label} · {item.party}</p><span className="shrink-0 text-sm tabular-nums">{formatRupiah(item.amount)}</span></div><p className="text-xs text-slate-500">{item.note} · {item.due}</p><Link to={`/${item.kind}`} className="text-xs font-semibold text-blue-600 hover:underline">Buka {item.label} →</Link></li>)}</ul> : <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500"><FiCheckCircle className="mx-auto mb-2 h-7 w-7 text-emerald-500" aria-hidden />Belum ada catatan yang jatuh tempo.</div>}
  </div>
}
