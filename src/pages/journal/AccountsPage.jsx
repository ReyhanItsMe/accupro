import { useCallback, useEffect, useState } from 'react'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import Button from '../../components/atoms/Button.jsx'
import Checkbox from '../../components/atoms/Checkbox.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import FormHelp from '../../components/molecules/FormHelp.jsx'
import Workspace from '../../components/layout/Workspace.jsx'
import { useRevealOnOpen } from '../../hooks/useRevealOnOpen.js'

const categories = ['ASSET','LIABILITY','EQUITY','REVENUE','EXPENSE']
const labels = {ASSET:'Aset',LIABILITY:'Kewajiban',EQUITY:'Ekuitas',REVENUE:'Pendapatan',EXPENSE:'Beban'}
export default function AccountsPage(){
 const [accounts,setAccounts]=useState(null),[groups,setGroups]=useState({}),[edit,setEdit]=useState(null),[form,setForm]=useState({code:'',name:'',category:'ASSET',normal_balance:'DEBIT'}),[error,setError]=useState('')
 const ready=isRealBackend()
 const editRef=useRevealOnOpen(Boolean(edit),edit?.id)
 const load=useCallback(async()=>{if(!ready)return;try{const [a,g]=await Promise.all([callBackend('get_accounts'),callBackend('get_account_groups')]);setAccounts(a);setGroups(Object.fromEntries(g.map(row=>[row.account_id,row.group])))}catch(e){setError(e.message)}},[ready])
 useEffect(()=>{void Promise.resolve().then(load)},[load])
 async function create(e){e.preventDefault();setError('');if(!form.code.trim()||!form.name.trim()){setError('Isi kode dan nama akun.');return}try{await callBackend('create_account',form);setForm({code:'',name:'',category:'ASSET',normal_balance:'DEBIT'});await load()}catch(err){setError(err.message)}}
 async function save(e){e.preventDefault();setError('');try{await callBackend('update_account',{id:edit.id,name:edit.name,group:edit.group,is_active:edit.is_active});setEdit(null);await load()}catch(err){setError(err.message)}}
 return <div className="space-y-5"><PageHeader dataTour="accounts-page" art eyebrow="Buku besar" title="Bagan akun" subtitle="Atur akun yang digunakan untuk mencatat transaksi usaha." />
 {!ready&&<p role="status" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Untuk mengelola akun, buka aplikasi AccuPro di Android.</p>}
 {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
 <Workspace aside={<>
  {ready&&<form onSubmit={create} noValidate className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="font-semibold">Tambah akun</h2><FormHelp id="accounts" /><div className="grid gap-3 sm:grid-cols-2"><Input id="code" label="Kode numerik" value={form.code} onChange={e=>setForm({...form,code:e.target.value})} required /><Input id="name" label="Nama akun" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required /><Select id="category" label="Kategori" value={form.category} onChange={e=>setForm({...form,category:e.target.value,normal_balance:['ASSET','EXPENSE'].includes(e.target.value)?'DEBIT':'CREDIT'})}>{categories.map(c=><option key={c} value={c}>{labels[c]}</option>)}</Select><Select id="normal" label="Saldo normal" value={form.normal_balance} onChange={e=>setForm({...form,normal_balance:e.target.value})}><option value="DEBIT">Debit</option><option value="CREDIT">Kredit</option></Select></div><Button type="submit">Tambah akun</Button></form>}
</>}>
 {ready&&!accounts?<Skeleton className="h-60 rounded-2xl"/>:categories.map(category=>{const list=accounts?.filter(a=>a.category===category)||[];if(!list.length)return null;return <section key={category} className="space-y-2"><h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">{labels[category]}</h2>{list.map(a=><div key={a.id} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-md"><div className="min-w-0"><strong className="block truncate text-sm">{a.code} · {a.name}</strong><span className="text-xs text-slate-500">{groups[a.id]||'Tanpa grup'} · {a.is_active?'Aktif':'Nonaktif'}</span></div><button type="button" className="shrink-0 rounded-xl bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700" onClick={()=>setEdit({...a,group:groups[a.id]||''})}>Edit</button></div>)}</section>})}
 {edit&&<form ref={editRef} onSubmit={save} className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50 p-4"><h2 className="font-semibold">Edit akun {edit.code}</h2><Input id="edit-name" label="Nama" value={edit.name} onChange={e=>setEdit({...edit,name:e.target.value})}/><Input id="edit-group" label="Grup (bebas)" value={edit.group} onChange={e=>setEdit({...edit,group:e.target.value})}/><label className="flex cursor-pointer items-center gap-2 text-sm"><Checkbox checked={edit.is_active} onChange={e=>setEdit({...edit,is_active:e.target.checked})} /> Akun aktif</label><p className="text-xs text-slate-600">Kode, kategori dan saldo normal tetap agar jurnal lama tidak berubah. Akun yang pernah digunakan tidak dapat dinonaktifkan.</p><div className="flex gap-2"><Button type="submit">Simpan</Button><Button type="button" variant="secondary" onClick={()=>setEdit(null)}>Batal</Button></div></form>}
 </Workspace>
 </div>
}
