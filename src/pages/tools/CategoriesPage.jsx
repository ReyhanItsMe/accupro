/** Daftar kategori/akun dari chart of accounts - untuk jurnal, neraca, laba rugi. */
import { useState } from 'react'
import { Link } from 'react-router'
import Input from '../../components/atoms/Input.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Workspace from '../../components/layout/Workspace.jsx'
import InsightCard from '../../components/molecules/InsightCard.jsx'
import { FiLayers, FiSearch } from 'react-icons/fi'
import { useAsyncData } from '../../hooks/useAsyncData.js'
import { journalService } from '../../services/journalService.js'

export default function CategoriesPage() {
  const [query,setQuery] = useState('')
  const {data,isLoading,error} = useAsyncData(() => journalService.listAccounts())
  const accounts = (data ?? []).filter(a => `${a.code} ${a.name} ${a.type}`.toLowerCase().includes(query.toLowerCase()))
  const groups = [...new Set(accounts.map(a => a.type))]
  return <div className="space-y-4"><PageHeader dataTour="categories-page" art eyebrow="Bagan akun" title="Kategori Akun" subtitle="Daftar akun yang tersedia untuk pencatatan jurnal." />
    <Workspace sideFirst aside={<>
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-1"><InsightCard icon={FiLayers} label="Akun ditemukan" value={accounts.length} detail="Bagan akun demo" /><InsightCard icon={FiSearch} label="Kelompok" value={groups.length} detail="Aset hingga beban" tone="violet" /></div>
    {!isLoading && groups.length > 0 && <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="mb-3 text-sm font-semibold">Komposisi akun</h2><div className="space-y-2.5">{groups.map((type,index) => {const count = accounts.filter(a => a.type === type).length; return <div key={type} className="grid grid-cols-[5rem_1fr_1.5rem] items-center gap-2 text-xs"><span className="truncate text-slate-600">{type}</span><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full transition-[width] duration-500" style={{width: `${accounts.length ? count / accounts.length * 100 : 0}%`,backgroundColor:['#2563eb','#6366f1','#10b981','#0ea5e9','#f59e0b'][index % 5]}} /></div><span className="text-right font-semibold tabular-nums">{count}</span></div>})}</div></div>}
    </>}>
    <Input id="category-search" label="Cari akun" placeholder="Kode, nama, atau jenis…" value={query} onChange={e => setQuery(e.target.value)} />
    <p className="text-xs text-slate-500">Pratinjau ini hanya menampilkan akun contoh. Untuk menambah akun usaha, buka aplikasi AccuPro di Android.</p>
    {error ? <p role="alert" className="text-sm text-red-600">{error.message}</p> : isLoading ? <Skeleton className="h-52 w-full rounded-xl" /> : groups.length ? groups.map(type => <section key={type} className="overflow-hidden rounded-xl border border-slate-200 bg-white"><h2 className="bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 uppercase">{type}</h2><ul className="divide-y divide-slate-100">{accounts.filter(a => a.type === type).map(a => <li key={a.code} className="flex justify-between gap-3 px-3 py-2.5 text-sm"><span className="min-w-0 truncate">{a.name}</span><span className="shrink-0 text-slate-500 tabular-nums">{a.code}</span></li>)}</ul></section>) : <p className="text-sm text-slate-500">Akun tidak ditemukan.</p>}
    <Link to="/journal/ledger" className="inline-block text-sm font-medium text-blue-600 hover:underline">Lihat Buku Besar →</Link>
    </Workspace>
  </div>
}
