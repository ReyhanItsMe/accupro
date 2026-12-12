/** Ekspor data jurnal & akun ke CSV (dengan BOM untuk Excel); berjalan di browser. */
import Workspace from '../../components/layout/Workspace.jsx'
import { FiDownload } from 'react-icons/fi'
import Button from '../../components/atoms/Button.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import { useAsyncData } from '../../hooks/useAsyncData.js'
import { journalService } from '../../services/journalService.js'
import { showToast } from '../../hooks/useToast.js'

const cell = value => `"${String(value ?? '').replaceAll('"','""')}"`
function downloadCsv(name, rows) {
  const csv = '\ufeff' + rows.map(row => row.map(cell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export default function ExportPage() {
  const jq = useAsyncData(() => journalService.listJournals())
  const aq = useAsyncData(() => journalService.listAccounts())
  const journals = jq.data ?? []; const accounts = aq.data ?? []
  const busy = jq.isLoading || aq.isLoading
  function exportJournals() { if (!journals.length) { showToast('Belum ada jurnal untuk diunduh.'); return } downloadCsv('accupro-jurnal.csv', [['ID','Tanggal','Keterangan','Kode Akun','Nama Akun','Debit','Kredit'],...journals.flatMap(j => j.lines.map(l => [j.id,j.date,j.description,l.accountCode,l.accountName,l.debit,l.credit]))]); showToast('File tabel jurnal berhasil diunduh.') }
  function exportAccounts() { if (!accounts.length) { showToast('Belum ada daftar akun untuk diunduh.'); return } downloadCsv('accupro-akun.csv', [['Kode','Nama','Jenis','Saldo Normal'],...accounts.map(a => [a.code,a.name,a.type,a.normalBalance])]); showToast('File tabel akun berhasil diunduh.') }
  return <div className="space-y-4"><PageHeader dataTour="export-page" art eyebrow="Simpan data" title="Unduh Data" subtitle="Unduh jurnal atau daftar akun sebagai file tabel (.csv) untuk dibuka di Excel atau aplikasi sejenis." />
    {(jq.error || aq.error) && <p role="alert" className="text-sm text-red-600">{jq.error?.message || aq.error?.message}</p>}
    {busy ? <Skeleton className="h-44 w-full rounded-2xl" /> : <Workspace aside={
<div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="font-semibold">Daftar Akun</h2><p className="text-sm text-slate-500">{accounts.length} akun beserta kode dan jenisnya.</p><Button onClick={exportAccounts}><FiDownload aria-hidden /> Unduh file tabel</Button></div>
    }>
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="font-semibold">Jurnal</h2><p className="text-sm text-slate-500">{journals.length} jurnal. Setiap akun dalam jurnal menjadi satu baris.</p><Button onClick={exportJournals}><FiDownload aria-hidden /> Unduh file tabel</Button></div>
    </Workspace>}
    <p className="text-xs text-slate-500">File cadangan pembukuan juga menyimpan invoice, tagihan, piutang, utang, transaksi stok/aset, pajak, gaji, dan pengaturan. File tabel di halaman ini hanya berisi jurnal atau daftar akun. Catatan dari versi lama disimpan terpisah.</p>
  </div>
}
