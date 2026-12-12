/** Laporan bug disusun di perangkat; tidak ada klaim pengiriman otomatis ke server. */
import Workspace from '../../components/layout/Workspace.jsx'
import { useState } from 'react'
import { FiCopy, FiDownload, FiExternalLink, FiShield } from 'react-icons/fi'
import Button from '../../components/atoms/Button.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import BackLink from '../../components/molecules/BackLink.jsx'
import { showToast } from '../../hooks/useToast.js'
import pkg from '../../../package.json'

const issueURL = 'https://github.com/ReyhanItsMe/accupro/issues/new'
function makeBugReport({ kind, title, summary, steps, expected, route }) {
  return `# ${title.trim()}\n\nJenis: ${kind}\nVersi: ${pkg.version}\nHalaman: ${route.trim() || '-'}\n\nApa yang terjadi:\n${summary.trim()}\n\nCara mengulang:\n${steps.trim() || '-'}\n\nYang diharapkan:\n${expected.trim() || '-'}\n\nCatatan: laporan dibuat di perangkat; jangan sertakan kata sandi, token, atau data keuangan asli.`
}
export default function BugReportPage() {
  const [kind, setKind] = useState('Bug')
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [steps, setSteps] = useState('')
  const [expected, setExpected] = useState('')
  const [route, setRoute] = useState('')
  const [error, setError] = useState('')
  const valid = title.trim().length >= 5 && summary.trim().length >= 10
  const report = makeBugReport({ kind, title, summary, steps, expected, route })
  function check() { if (!valid) { setError('Isi judul minimal 5 karakter dan penjelasan minimal 10 karakter.'); return false }; setError(''); return true }
  async function copy() {
    if (!check()) return
    try { await navigator.clipboard.writeText(report); showToast('Laporan disalin · belum dikirim') }
    catch { setError('Tidak bisa mengakses clipboard. Coba unduh laporan.'); }
  }
  function download() {
    if (!check()) return
    const blob = new Blob([report], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = 'accupro-laporan-bug.md'; document.body.append(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 3000)
    showToast('Laporan diunduh · belum dikirim')
  }
  return <div className="space-y-5">
    <div className="space-y-2.5"><BackLink to="/help" label="Kembali ke Pusat Bantuan" /><PageHeader dataTour="bug-report-page" art eyebrow="Pusat bantuan" title="Lapor Bug" subtitle="Bantu kami memahami kendalanya. Tidak ada data yang dikirim tanpa tindakanmu." /></div>
    <div className="flex items-start gap-2 rounded-xl bg-blue-50 p-3 text-xs leading-relaxed text-blue-900"><FiShield className="mt-0.5 shrink-0" aria-hidden /><span>Jangan tulis PIN, token, alamat pribadi, atau nominal transaksi sensitif. Formulir hanya menyusun laporan lokal; salin, unduh, atau kirim sendiri lewat halaman issue proyek.</span></div>
    <Workspace aside={<section className="rounded-2xl border border-slate-200 bg-white p-4"><h2 className="text-sm font-semibold">Kirim sendiri lewat GitHub</h2><p className="mt-1 text-xs text-slate-500">Salin laporan di atas, lalu tempel di halaman issue proyek. Kamu mungkin perlu masuk ke akun GitHub. Membuka tautan tidak mengirim laporan otomatis.</p><a href={issueURL} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 text-sm font-semibold text-blue-700 transition-colors hover:bg-blue-100"><FiExternalLink aria-hidden /> Buka halaman issue</a></section>}>
    <form onSubmit={event => event.preventDefault()} noValidate className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <Select id="bug-kind" label="Jenis laporan" value={kind} onChange={event => setKind(event.target.value)}><option value="Bug">Bug / aplikasi bermasalah</option><option value="Tampilan">Tampilan / interaksi</option><option value="Saran">Saran fitur</option></Select>
      <Input id="bug-title" label="Judul masalah *" value={title} onChange={event => setTitle(event.target.value)} placeholder="Contoh: Kalender tidak menampilkan transaksi" maxLength={120} />
      <div className="space-y-1"><label htmlFor="bug-summary" className="text-sm font-medium text-slate-700">Apa yang terjadi? *</label><textarea id="bug-summary" rows={4} value={summary} onChange={event => setSummary(event.target.value)} maxLength={3000} placeholder="Jelaskan masalah dengan singkat, tanpa data rahasia…" className="w-full resize-y rounded-xl border border-slate-300 bg-white p-3 text-base focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none sm:text-sm" /><p className="text-right text-[11px] text-slate-400">{summary.length}/3000</p></div>
      <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1"><label htmlFor="bug-steps" className="text-sm font-medium text-slate-700">Langkah untuk mengulang</label><textarea id="bug-steps" rows={3} value={steps} onChange={event => setSteps(event.target.value)} maxLength={1000} placeholder="1. Buka halaman…" className="w-full resize-y rounded-xl border border-slate-300 bg-white p-3 text-base focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none sm:text-sm" /></div><div className="space-y-1"><label htmlFor="bug-expected" className="text-sm font-medium text-slate-700">Yang seharusnya terjadi</label><textarea id="bug-expected" rows={3} value={expected} onChange={event => setExpected(event.target.value)} maxLength={1000} placeholder="Seharusnya tampil…" className="w-full resize-y rounded-xl border border-slate-300 bg-white p-3 text-base focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none sm:text-sm" /></div></div>
      <Input id="bug-route" label="Halaman terkait (opsional)" value={route} onChange={event => setRoute(event.target.value)} placeholder="Contoh: /journal" maxLength={100} />
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2"><Button type="button" onClick={copy}><FiCopy aria-hidden /> Salin laporan</Button><Button type="button" variant="secondary" onClick={download}><FiDownload aria-hidden /> Unduh .md</Button></div>
    </form>
    </Workspace>
  </div>
}
