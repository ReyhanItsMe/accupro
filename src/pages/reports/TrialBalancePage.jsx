import { useCallback, useEffect, useState } from 'react'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { formatRupiah } from '../../utils/formatters.js'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Workspace from '../../components/layout/Workspace.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import Button from '../../components/atoms/Button.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
const today=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
export default function TrialBalancePage(){
 const [date,setDate]=useState(today),[stage,setStage]=useState('POST'),[data,setData]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(false)
 const ready=isRealBackend()
 const load=useCallback(async()=>{if(!ready)return;setLoading(true);setError('');try{setData(await callBackend('get_trial_balance',{end_date:date,stage}))}catch(e){setError(e.message);setData(null)}finally{setLoading(false)}},[ready,date,stage])
 useEffect(()=>{void Promise.resolve().then(load)},[load])
 return <div className="space-y-5"><PageHeader dataTour="trial-balance-page" art eyebrow="Laporan" title="Neraca saldo" subtitle="Periksa total debit dan kredit sebelum atau sesudah penyesuaian." />
 <Workspace sideFirst aside={<>
 {!ready?<p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Untuk melihat laporan, buka aplikasi AccuPro di Android.</p>:<div className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-2"><Input id="trial-date" type="date" label="Sampai tanggal" value={date} onChange={e=>setDate(e.target.value)}/><Select id="trial-stage" label="Tahap" value={stage} onChange={e=>setStage(e.target.value)}><option value="PRE">Sebelum penyesuaian</option><option value="POST">Sesudah penyesuaian</option></Select></div>}
 </>}>
 {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error} <Button size="sm" onClick={load}>Ulangi</Button></p>}
 {loading?<Skeleton className="h-56 rounded-2xl"/>:data&&<div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm"><table className="w-full min-w-[450px] text-sm"><thead className="bg-blue-50 text-left text-blue-900"><tr><th className="p-3">Akun</th><th className="p-3 text-right">Debit</th><th className="p-3 text-right">Kredit</th></tr></thead><tbody>{data.rows.map(r=><tr key={r.account_id} className="border-t border-slate-100"><td className="p-3">{r.code} · {r.name}</td><td className="p-3 text-right tabular-nums">{formatRupiah(r.debit)}</td><td className="p-3 text-right tabular-nums">{formatRupiah(r.credit)}</td></tr>)}</tbody><tfoot className="border-t-2 border-blue-200 bg-blue-50 font-bold"><tr><td className="p-3">Total</td><td className="p-3 text-right tabular-nums">{formatRupiah(data.total_debit)}</td><td className="p-3 text-right tabular-nums">{formatRupiah(data.total_credit)}</td></tr></tfoot></table></div>}
 </Workspace>
 </div>
}
