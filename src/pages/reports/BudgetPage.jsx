import Workspace from '../../components/layout/Workspace.jsx'
import { useEffect, useState } from 'react'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { formatRupiah } from '../../utils/formatters.js'
import { useTrashRecord } from '../../hooks/useTrashRecord.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import Button from '../../components/atoms/Button.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import FormHelp from '../../components/molecules/FormHelp.jsx'
export default function BudgetPage(){
 const [month,setMonth]=useState(()=>new Date().toISOString().slice(0,7)),[accounts,setAccounts]=useState([]),[account,setAccount]=useState(''),[amount,setAmount]=useState(''),[rows,setRows]=useState(null),[ratios,setRatios]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const ready=isRealBackend()
 useEffect(()=>{if(ready)callBackend('get_accounts').then(a=>setAccounts(a.filter(x=>x.is_active&&['REVENUE','EXPENSE'].includes(x.category)))).catch(e=>setError(e.message))},[ready])
 async function load(){if(!ready)return;setError('');setBusy(true);try{const [b,r]=await Promise.all([callBackend('get_budgets',{month}),callBackend('get_ratios',{month})]);setRows(b);setRatios(r)}catch(e){setError(e.message);setRows(null);setRatios(null)}finally{setBusy(false)}}
 const {requestTrash,trashDialog}=useTrashRecord(load)
 async function save(e){e.preventDefault();setError('');if(!Number.isSafeInteger(Number(amount))||Number(amount)<0){setError('Anggaran harus bilangan rupiah tidak negatif.');return}try{await callBackend('set_budget',{month,account_id:account,amount:Number(amount)});setAmount('');await load()}catch(err){setError(err.message)}}
 const percent=v=>v===null||v===undefined?'-':`${v.toFixed(1)}%`
 return <div className="space-y-5"><PageHeader dataTour="budget-page" art eyebrow="Perencanaan" title="Anggaran & rasio" subtitle="Bandingkan target bulanan dengan pendapatan dan beban yang tercatat." />
  <Workspace sideFirst aside={ready ? <><div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm"><Input id="budget-month" type="month" label="Bulan" value={month} onChange={e=>{setMonth(e.target.value);setRows(null);setRatios(null)}}/><Button type="button" onClick={load} disabled={busy}>Lihat anggaran & rasio</Button></div><form onSubmit={save} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="font-semibold">Tetapkan / ubah anggaran</h2><FormHelp id="budget" /><Select id="budget-account" label="Akun" value={account} onChange={e=>setAccount(e.target.value)}><option value="">Pilih akun</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</Select><Input id="budget-amount" type="number" min="0" step="1" label="Target (Rp)" value={amount} onChange={e=>setAmount(e.target.value)}/><Button type="submit" disabled={!account||!amount||busy}>Simpan target</Button></form></> : undefined}>
  {!ready && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Untuk mengatur anggaran, buka aplikasi AccuPro di Android.</p>}
 {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}{busy&&<Skeleton className="h-40 rounded-2xl"/>}
 {rows&&<section className="space-y-2"><h2 className="font-bold">Anggaran vs realisasi · {month}</h2>{rows.length===0?<p className="text-sm text-slate-500">Belum ada akun yang diberi anggaran.</p>:rows.map(r=><div key={r.account_id} className="flex flex-col gap-2 rounded-xl bg-white p-3 text-sm shadow-sm sm:flex-row sm:items-center sm:justify-between"><div><strong>{r.code} · {r.name}</strong><p className="mt-1 text-slate-600">Target {formatRupiah(r.budget)} · Aktual {formatRupiah(r.actual)} · Selisih {formatRupiah(r.variance)}</p></div><button type="button" onClick={()=>requestTrash('budget',`${r.account_id}|${month}`,`${r.code} · ${r.name} · ${month}`,'Target anggaran ini disembunyikan dari perbandingan hingga dipulihkan atau dihapus permanen.')} className="self-start rounded-lg px-3 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:outline-none">Pindahkan ke Sampah</button></div>)}</section>}
 {ratios&&<section className="space-y-2 rounded-2xl bg-blue-50 p-4 text-sm"><h2 className="font-bold">Rasio sederhana · {month}</h2><p>Utang / aset: <strong>{percent(ratios.debt_to_assets)}</strong></p><p>Margin laba bersih: <strong>{percent(ratios.net_margin)}</strong></p><p>Laba / aset akhir bulan: <strong>{percent(ratios.return_on_assets)}</strong></p><p className="text-xs text-slate-600">Rasio memakai posisi aset/utang di akhir bulan dan laba bulan berjalan; bukan analisis likuiditas atau ROA berbasis aset rata-rata. Tanda "-" berarti penyebut nol.</p></section>}
  </Workspace>
 {trashDialog}
 </div>
}
