/** Jurnal: ringkasan, pencarian, filter bulan, dan rincian double-entry. */
import { useState } from 'react'
import { Link } from 'react-router'
import { FiPlus, FiBookOpen, FiAlertCircle, FiLayers, FiFileText, FiCheckCircle } from 'react-icons/fi'
import Button from '../../components/atoms/Button.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import InsightCard from '../../components/molecules/InsightCard.jsx'
import LedgerTable from '../../components/organisms/LedgerTable.jsx'
import EmptyState from '../../components/molecules/EmptyState.jsx'
import Workspace from '../../components/layout/Workspace.jsx'
import { useAsyncData } from '../../hooks/useAsyncData.js'
import { journalService } from '../../services/journalService.js'
import { availableMonths } from '../../utils/reporting.js'
import { formatRupiah } from '../../utils/formatters.js'
import { isRealBackend } from '../../services/tauriBridge.js'
import { useTrashRecord } from '../../hooks/useTrashRecord.jsx'

function TableSkeleton() {
  return <div aria-busy="true" className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">{Array.from({length:6},(_,i)=><div key={i} className="flex gap-4 py-3"><Skeleton className="h-4 w-16" /><Skeleton className="h-4 flex-1" /><Skeleton className="h-4 w-20" /></div>)}</div>
}
export default function JournalListPage() {
  const { data, isLoading, error, refresh } = useAsyncData(() => journalService.listJournals())
  const { requestTrash, trashDialog } = useTrashRecord(refresh)
  const [query, setQuery] = useState('')
  const [month, setMonth] = useState('all')
  const journals = data ?? []
  const months = availableMonths(journals)
  const filtered = journals.filter(j => (month === 'all' || j.date.startsWith(month)) && `${j.description} ${j.id} ${j.lines.map(l=>l.accountName).join(' ')}`.toLocaleLowerCase('id-ID').includes(query.toLocaleLowerCase('id-ID')))
  const totalDebit = filtered.reduce((sum,j)=>sum+j.lines.reduce((n,l)=>n+(l.debit||0),0),0)
  const ready = isRealBackend()
  return <div className="space-y-5">
    <PageHeader dataTour="journal-page" art eyebrow="Pembukuan" title="Jurnal Transaksi" subtitle="Setiap catatan terhubung lewat debit dan kredit yang seimbang." action={<span data-tour="journal-create"><Button as={Link} size="sm" to="/journal/new"><FiPlus aria-hidden /> Baru</Button></span>} />
    <Workspace sideFirst aside={
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-1">
      {isLoading ? Array.from({length:3},(_,i)=><Skeleton key={i} className="h-28 rounded-2xl" />) : <>
        <InsightCard icon={FiFileText} label="Transaksi ditampilkan" value={filtered.length} detail={`${journals.length} total jurnal`} />
        <InsightCard icon={FiCheckCircle} label="Total debit" value={formatRupiah(totalDebit)} detail="Periode / hasil pencarian" tone="emerald" />
        <InsightCard icon={FiLayers} label="Periode aktif" value={month === 'all' ? 'Semua' : months.find(m=>m.key===month)?.label ?? month} detail="Bisa disaring per bulan" tone="violet" />
      </>}
    </div>
    }>
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between"><h2 className="text-sm font-bold">Telusuri catatan</h2><Link to="/journal/ledger" className="text-xs font-semibold text-blue-700 hover:underline">Buku Besar →</Link></div>
      <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
        <Input id="journal-query" label="Cari jurnal" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Deskripsi, ID, akun…" />
        <Select id="journal-month" label="Periode" value={month} onChange={event=>setMonth(event.target.value)}><option value="all">Semua periode</option>{months.map(m=><option key={m.key} value={m.key}>{m.label}</option>)}</Select>
      </div>
    </section>
    {error ? <EmptyState icon={FiAlertCircle} title="Gagal memuat jurnal" description={error.message} action={<Button onClick={refresh}>Coba lagi</Button>} /> : isLoading ? <TableSkeleton /> : filtered.length ? <LedgerTable journals={filtered} onTrash={ready ? journal => requestTrash('journal', journal.backendId, `${journal.referenceNo || journal.id.slice(0, 8)} · ${journal.description}`, 'Jika jurnal berasal dari invoice, gaji, stok, aset, pajak, atau kas kecil, seluruh catatan terkait dipindahkan sebagai satu kelompok.') : undefined} /> : <EmptyState icon={FiBookOpen} title={journals.length ? 'Belum ada hasil' : 'Belum ada jurnal'} description={journals.length ? 'Ubah pencarian atau pilih periode lain.' : 'Catat transaksi pertama Anda untuk memulai pembukuan.'} action={!journals.length ? <Button as={Link} to="/journal/new"><FiPlus aria-hidden /> Buat Jurnal</Button> : null} />}
    </Workspace>
    {trashDialog}
  </div>
}
