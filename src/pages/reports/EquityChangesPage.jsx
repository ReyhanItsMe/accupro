import Workspace from '../../components/layout/Workspace.jsx'
import { useState } from 'react'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { formatRupiah } from '../../utils/formatters.js'
import { useTrashRecord } from '../../hooks/useTrashRecord.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Input from '../../components/atoms/Input.jsx'
import Button from '../../components/atoms/Button.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
export default function EquityChangesPage(){
 const [start,setStart]=useState(()=>new Date().getFullYear()+'-01-01'),[end,setEnd]=useState(()=>new Date().toISOString().slice(0,10)),[data,setData]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState('')
 async function load(){setLoading(true);setError('');try{setData(await callBackend('get_equity_statement',{start_date:start,end_date:end}))}catch(e){setData(null);setError(e.message)}finally{setLoading(false)}}
 const {requestTrash,trashDialog}=useTrashRecord(load)
 const rows=data&&[['Ekuitas awal',data.opening],['Setoran / penarikan modal bersih',data.capital_movement],['Laba / rugi periode',data.net_profit],['Ekuitas akhir',data.ending]]
 return <div className="space-y-5"><PageHeader dataTour="equity-changes-page" art eyebrow="Laporan keuangan" title="Perubahan modal" subtitle="Lihat perubahan modal awal, transaksi pemilik, laba/rugi, dan modal akhir." />
  <Workspace sideFirst aside={isRealBackend() ? <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm"><div className="grid gap-3 sm:grid-cols-2"><Input id="equity-from" type="date" label="Dari" value={start} onChange={e=>{setStart(e.target.value);setData(null)}}/><Input id="equity-to" type="date" label="Sampai" value={end} onChange={e=>{setEnd(e.target.value);setData(null)}}/></div><Button type="button" onClick={load} disabled={loading}>Hitung laporan</Button></div> : undefined}>
  {!isRealBackend() && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Untuk melihat laporan perubahan modal, buka aplikasi AccuPro di Android.</p>}
 {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}{loading&&<Skeleton className="h-48 rounded-2xl"/>}
 {rows&&<><section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><h2 className="bg-blue-50 p-4 text-sm font-bold text-blue-900">{data.start_date} s.d. {data.end_date}</h2>{rows.map(([label,amount],i)=><div key={label} className={`flex justify-between gap-3 border-t border-slate-100 p-4 text-sm ${i===3?'bg-blue-50 font-bold':''}`}><span>{label}</span><span className="tabular-nums">{formatRupiah(amount)}</span></div>)}</section><section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4"><h2 className="font-bold">Transaksi pemilik</h2>{data.movements?.length ? data.movements.map(row=><div key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 py-3 text-sm"><span>{row.date} · {row.description} · {formatRupiah(row.amount)}</span><button type="button" onClick={()=>requestTrash('journal',row.id,row.description,'Jurnal setoran atau penarikan modal terkait akan ikut dipindahkan bersama.')} className="rounded-lg px-3 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:outline-none">Pindahkan ke Sampah</button></div>) : <p className="text-sm text-slate-500">Tidak ada setoran atau penarikan pada periode ini.</p>}</section></>}
  </Workspace>
 {trashDialog}
 </div>
}
