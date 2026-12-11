import { useEffect, useState } from 'react'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { formatRupiah } from '../../utils/formatters.js'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import Button from '../../components/atoms/Button.jsx'
import useConfirmDialog from '../../hooks/useConfirmDialog.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import FormHelp from '../../components/molecules/FormHelp.jsx'
export default function PeriodClosePage(){
 const [period,setPeriod]=useState(()=>new Date().toISOString().slice(0,7)),[equity,setEquity]=useState(''),[accounts,setAccounts]=useState([]),[preview,setPreview]=useState(null),[error,setError]=useState(''),[result,setResult]=useState(''),[busy,setBusy]=useState(false)
 const ready=isRealBackend()
 const {requestConfirmation,confirmationDialog}=useConfirmDialog()
 useEffect(()=>{if(!ready)return;callBackend('get_accounts').then(rows=>setAccounts(rows.filter(a=>a.category==='EQUITY'&&a.is_active))).catch(e=>setError(e.message))},[ready])
 async function prepare(){setError('');setResult('');setBusy(true);try{setPreview(await callBackend('preview_period_close',{period,equity_account_id:equity}))}catch(e){setPreview(null);setError(e.message)}finally{setBusy(false)}}
 async function post(){if(!preview)return;if(!await requestConfirmation({title:'Tutup periode pembukuan?',description:`Tutup periode ${preview.period}? Periode ini akan dikunci dan tidak bisa ditutup lagi.`,confirmLabel:'Tutup periode'}))return;setError('');setBusy(true);try{await callBackend('post_period_close',{period:preview.period,equity_account_id:preview.equity_account_id,fingerprint:preview.fingerprint});setResult(`Periode ${preview.period} berhasil ditutup.`);setPreview(null)}catch(e){setError(e.message);setPreview(null)}finally{setBusy(false)}}
 return <div className="space-y-5"><PageHeader dataTour="period-close-page" art eyebrow="Akhir periode" title="Penutupan buku" subtitle="Periksa laba/rugi dan jurnal sebelum menutup periode." />
 {!ready?<p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Untuk menutup periode pembukuan, buka aplikasi AccuPro di Android.</p>:<div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm"><FormHelp id="period-close" /><Input id="close-period" type="month" label="Periode YYYY-MM" value={period} onChange={e=>{setPeriod(e.target.value);setPreview(null)}}/><Select id="equity-account" label="Akun modal tujuan" value={equity} onChange={e=>{setEquity(e.target.value);setPreview(null)}}><option value="">Pilih akun ekuitas</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</Select><p className="text-xs text-slate-500">Gunakan akun laba ditahan/modal sesuai kebijakan usaha. Penutupan tidak bisa menghapus jurnal lama dan tidak boleh mundur setelah periode berikutnya tertutup.</p><Button type="button" disabled={!period||!equity||busy} onClick={prepare}>Lihat pratinjau</Button></div>}
 {busy&&<Skeleton className="h-24 rounded-2xl"/>}{error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}{result&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{result}</p>}
 {preview&&<section className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50 p-4"><h2 className="font-bold">Pratinjau {preview.period}</h2><p className="text-sm">Laba / rugi: <strong>{formatRupiah(preview.profit)}</strong></p>{preview.entries.map((row,i)=><div key={i} className="flex justify-between gap-3 border-t border-blue-100 py-2 text-sm"><span>{accounts.find(a=>a.id===row.account_id)?.name||row.account_id}</span><span className="text-right tabular-nums">Debit {formatRupiah(row.debit)} · Kredit {formatRupiah(row.credit)}</span></div>)}<Button type="button" disabled={!preview.entries.length||busy} onClick={post}>Tutup periode</Button></section>}
 {confirmationDialog}
 </div>
}
