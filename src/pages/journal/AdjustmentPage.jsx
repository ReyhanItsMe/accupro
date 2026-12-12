import Workspace from '../../components/layout/Workspace.jsx'
import { useEffect, useState } from 'react'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { formatRupiah } from '../../utils/formatters.js'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import Button from '../../components/atoms/Button.jsx'
import useConfirmDialog from '../../hooks/useConfirmDialog.jsx'
import FormHelp from '../../components/molecules/FormHelp.jsx'

const empty=()=>({account_id:'',debit:'',credit:''})
export default function AdjustmentPage(){
 const [date,setDate]=useState(()=>new Date().toISOString().slice(0,10)),[description,setDescription]=useState(''),[lines,setLines]=useState([empty(),empty()]),[accounts,setAccounts]=useState([]),[preview,setPreview]=useState(null),[key,setKey]=useState(()=>crypto.randomUUID()),[error,setError]=useState(''),[posted,setPosted]=useState(''),[busy,setBusy]=useState(false)
 const ready=isRealBackend()
 const {requestConfirmation,confirmationDialog}=useConfirmDialog()
 useEffect(()=>{if(ready)callBackend('get_accounts').then(a=>setAccounts(a.filter(x=>x.is_active))).catch(e=>setError(e.message))},[ready])
 function change(i,patch){setLines(v=>v.map((x,n)=>n===i?{...x,...patch}:x));setPreview(null)}
 function payload(){return {transaction_date:date,description,entries:lines.map(x=>({account_id:x.account_id,debit:Number(x.debit||0),credit:Number(x.credit||0)}))}}
 async function prepare(){setError('');setPosted('');setBusy(true);try{setPreview(await callBackend('preview_adjustment',payload()))}catch(e){setError(e.message)}finally{setBusy(false)}}
 async function post(){if(!preview)return;if(!await requestConfirmation({title:'Simpan jurnal penyesuaian?',description:'Simpan jurnal penyesuaian setelah memeriksa debit dan kredit?',confirmLabel:'Simpan jurnal'}))return;setBusy(true);setError('');try{const j=await callBackend('post_adjustment',{...payload(),idempotency_key:key,fingerprint:preview.fingerprint});setPosted(`Jurnal ${j.reference_no} berhasil disimpan`);setKey(crypto.randomUUID());setLines([empty(),empty()]);setDescription('');setPreview(null)}catch(e){setError(e.message);setPreview(null)}finally{setBusy(false)}}
 return <div className="space-y-5"><PageHeader dataTour="adjustment-page" art eyebrow="Akhir periode" title="Jurnal penyesuaian" subtitle="Periksa debit dan kredit, lalu simpan jurnal penyesuaian." />
  <Workspace aside={ready ? (preview ? <section className="space-y-2 rounded-2xl border border-blue-200 bg-blue-50 p-4"><h2 className="font-bold">Pratinjau · {preview.transaction_date}</h2><p className="text-sm">{preview.description}</p>{preview.entries.map((r,i)=><div key={i} className="flex justify-between gap-2 border-t border-blue-100 py-2 text-sm"><span>{accounts.find(a=>a.id===r.account_id)?.name}</span><span className="text-right tabular-nums">Debit {formatRupiah(r.debit)} · Kredit {formatRupiah(r.credit)}</span></div>)}<Button type="button" disabled={busy} onClick={post}>Simpan penyesuaian</Button></section> : <p className="rounded-2xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">Pratinjau belum dibuat. Isi baris jurnal, lalu pilih Pratinjau jurnal.</p>) : undefined}>
  {!ready ? <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Untuk membuat penyesuaian, buka aplikasi AccuPro di Android.</p> : <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm"><FormHelp id="adjustment" /><Input id="adj-date" type="date" label="Tanggal" value={date} onChange={e=>{setDate(e.target.value);setPreview(null)}}/><Input id="adj-desc" label="Keterangan" value={description} onChange={e=>{setDescription(e.target.value);setPreview(null)}} />{lines.map((line,i)=><div key={i} className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-3"><Select id={`adj-account-${i}`} label={`Akun ${i+1}`} value={line.account_id} onChange={e=>change(i,{account_id:e.target.value})}><option value="">Pilih akun</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</Select><Input id={`adj-debit-${i}`} type="number" min="0" step="1" label="Debit (Rp)" value={line.debit} onChange={e=>change(i,{debit:e.target.value,credit:''})}/><Input id={`adj-credit-${i}`} type="number" min="0" step="1" label="Kredit (Rp)" value={line.credit} onChange={e=>change(i,{credit:e.target.value,debit:''})}/></div>)}<div className="flex flex-wrap gap-2"><Button type="button" variant="secondary" onClick={()=>{setLines(v=>[...v,empty()]);setPreview(null)}} disabled={lines.length>=100}>Tambah baris</Button>{lines.length>2&&<Button type="button" variant="secondary" onClick={()=>{setLines(v=>v.slice(0,-1));setPreview(null)}}>Hapus baris terakhir</Button>}<Button type="button" disabled={busy} onClick={prepare}>Pratinjau jurnal</Button></div></div>}
 {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}{posted&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{posted}</p>}
  </Workspace>
 {confirmationDialog}
 </div>
}
