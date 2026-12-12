/** Kalender transaksi: pilih bulan & hari, lihat jurnal pada hari terpilih. */
import { useState } from 'react'
import { Link } from 'react-router'
import { FiChevronLeft, FiChevronRight, FiCalendar, FiActivity } from 'react-icons/fi'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Workspace from '../../components/layout/Workspace.jsx'
import InsightCard from '../../components/molecules/InsightCard.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import { useAsyncData } from '../../hooks/useAsyncData.js'
import { journalService } from '../../services/journalService.js'
import { formatRupiah } from '../../utils/formatters.js'

function localToday() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` }
export default function CalendarPage() {
  const [selected, setSelected] = useState(localToday)
  const [ym, setYm] = useState(() => localToday().slice(0,7))
  const {data,isLoading,error} = useAsyncData(() => journalService.listJournals())
  const journals = data ?? []
  const [year,month] = ym.split('-').map(Number)
  const offset = (new Date(year,month-1,1).getDay()+6)%7
  const days = new Date(year,month,0).getDate()
  const counts = journals.reduce((acc,j) => {acc[j.date] = (acc[j.date] || 0)+1; return acc}, {})
  const current = journals.filter(j => j.date === selected)
  function shift(n) { const d = new Date(year,month-1+n,1); const next = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; setYm(next); setSelected(`${next}-01`) }
  return <div className="space-y-4"><PageHeader dataTour="calendar-page" art eyebrow="Agenda keuangan" title="Kalender" subtitle="Aktivitas jurnal per hari." />
    <Workspace aside={<>
    <h3 className="font-semibold">Jurnal {selected}</h3>
    {error ? <p role="alert" className="text-sm text-red-600">{error.message}</p> : isLoading ? <Skeleton className="h-24 w-full rounded-xl" /> : current.length ? <ul className="space-y-2">{current.map(j => <li key={j.id} className="rounded-xl border border-slate-200 bg-white p-3"><p className="font-medium">{j.description}</p><p className="text-xs text-slate-500">{j.id} · {formatRupiah(j.lines.reduce((n,l)=>n+(l.debit||0),0))}</p></li>)}</ul> : <p className="text-sm text-slate-500">Tidak ada jurnal di tanggal ini.</p>}
    <Link to="/journal/new" className="inline-block text-sm font-medium text-blue-600 hover:underline">Buat jurnal baru →</Link>
    </>}>
    <div className="grid grid-cols-2 gap-3">{isLoading ? <><Skeleton className="h-28 rounded-2xl" /><Skeleton className="h-28 rounded-2xl" /></> : <><InsightCard icon={FiCalendar} label="Transaksi bulan ini" value={journals.filter(j => j.date.startsWith(ym)).length} detail={ym} /><InsightCard icon={FiActivity} label="Hari aktif" value={Object.keys(counts).filter(key => key.startsWith(ym)).length} detail="Ada catatan jurnal" tone="violet" /></>}</div>
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-4 flex items-center justify-between"><button type="button" aria-label="Bulan sebelumnya" onClick={() => shift(-1)} className="cursor-pointer rounded-lg p-2 hover:bg-slate-100"><FiChevronLeft /></button><h2 className="font-semibold">{new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric'}).format(new Date(year,month-1,1))}</h2><button type="button" aria-label="Bulan berikutnya" onClick={() => shift(1)} className="cursor-pointer rounded-lg p-2 hover:bg-slate-100"><FiChevronRight /></button></div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs">{['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(d => <span key={d} className="py-2 font-semibold text-slate-500">{d}</span>)}
        {Array.from({length:offset},(_,i) => <span key={`empty-${i}`} />)}
        {Array.from({length:days},(_,i) => {const iso = `${ym}-${String(i+1).padStart(2,'0')}`; return <button key={iso} type="button" onClick={() => setSelected(iso)} aria-label={`${iso}${counts[iso] ? `, ${counts[iso]} jurnal` : ''}`} aria-pressed={iso === selected} className={`relative flex h-11 cursor-pointer flex-col items-center justify-center rounded-lg transition-colors ${iso===selected ? 'bg-blue-600 text-white' : 'hover:bg-blue-50'}`}>{i+1}{counts[iso] && <span className={`h-1 w-1 rounded-full ${iso === selected ? 'bg-white' : 'bg-blue-600'}`} />}</button>})}
      </div>
    </div>
    </Workspace>
  </div>
}
