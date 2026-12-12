/** Arsip browser pra-SQLite; transaksi baru memakai OpenItemsPage agar masuk jurnal SQLite. */
import { useState } from 'react'
import { Link } from 'react-router'
import { FiCheckCircle, FiClock, FiPieChart } from 'react-icons/fi'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import InsightCard from '../../components/molecules/InsightCard.jsx'
import Workspace from '../../components/layout/Workspace.jsx'
import { formatRupiah } from '../../utils/formatters.js'

const configs = {
  invoice: { title: 'Invoice', party: 'Pelanggan', subtitle: 'Arsip invoice lama yang tersimpan di browser.' },
  bills: { title: 'Tagihan', party: 'Penagih', subtitle: 'Arsip tagihan lama yang tersimpan di browser.' },
  receivable: { title: 'Piutang', party: 'Debitur', subtitle: 'Arsip piutang lama yang tersimpan di browser.' },
  payable: { title: 'Hutang', party: 'Kreditur', subtitle: 'Arsip hutang lama yang tersimpan di browser.' },
}
const connectedRoutes = { invoice: '/invoice', bills: '/bills', receivable: '/receivable', payable: '/payable' }
const routeLabels = { invoice: 'Invoice / Piutang', bills: 'Tagihan / Utang', receivable: 'Piutang', payable: 'Utang' }
const storageKey = kind => `accupro.records.${kind}`
function load(kind) {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey(kind)) || '[]')
    return Array.isArray(data) ? data : []
  } catch { return [] }
}

export default function RecordsPage({ kind, archive = false }) {
  const config = configs[kind]
  const [records] = useState(() => load(kind))
  const outstanding = records.filter(record => !record.paid).reduce((sum, record) => sum + record.amount, 0)
  const total = records.reduce((sum, record) => sum + record.amount, 0)
  const paid = total - outstanding

  return <div className="space-y-4">
    <PageHeader art eyebrow="Arsip catatan lama" title={`${config.title} · Arsip`} subtitle={config.subtitle} />
    <div role="note" className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
      <p>Catatan ini berasal dari versi lama dan belum masuk ke jurnal atau laporan. Catatan tidak dipindahkan otomatis karena tanggal transaksi atau rincian akun mungkin belum lengkap.</p>
      <Link to={connectedRoutes[kind]} className="font-bold text-blue-800 underline">Untuk transaksi baru, buka {routeLabels[kind]} terhubung →</Link>
    </div>
    <Workspace aside={<>
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-1">
      <InsightCard icon={FiClock} label="Belum lunas" value={formatRupiah(outstanding)} detail={`${records.filter(record => !record.paid).length} arsip`} tone="amber" />
      <InsightCard icon={FiCheckCircle} label="Sudah lunas" value={formatRupiah(paid)} detail={`${records.filter(record => record.paid).length} arsip`} tone="emerald" />
    </div>
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex justify-between text-xs"><span className="flex items-center gap-1.5 font-semibold"><FiPieChart className="text-blue-600" aria-hidden />Status arsip lama</span><span className="tabular-nums text-slate-500">{total ? Math.round(paid / total * 100) : 0}% lunas</span></div>
      <div className="h-2 overflow-hidden rounded-full bg-amber-100"><div className="h-full rounded-full bg-linear-to-r from-blue-500 to-emerald-400" style={{ width: `${total ? Math.max(0, Math.min(100, paid / total * 100)) : 0}%` }} /></div>
    </div>
    </>}>
    {archive && records.length ? <ul className="space-y-2">{records.map(record => <li key={record.id} className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex min-w-0 items-start justify-between gap-2"><div className="min-w-0"><p className="truncate font-semibold">{record.party}</p><p className="truncate text-sm text-slate-600">{record.note}</p><p className="text-xs text-slate-500">Jatuh tempo: {record.due}</p></div><strong className="shrink-0 text-sm tabular-nums">{formatRupiah(record.amount)}</strong></div>
      <div className="mt-2 flex items-center gap-2"><span className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${record.paid ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}><FiCheckCircle aria-hidden />{record.paid ? 'Lunas (arsip)' : 'Belum lunas (arsip)'}</span></div>
    </li>)}</ul> : <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">{records.length ? 'Belum ada arsip lama.' : 'Arsip browser ini kosong.'}</div>}
    {!archive && <p className="text-sm text-slate-500">Transaksi baru dicatat di halaman pembukuan utama.</p>}
    </Workspace>
  </div>
}
