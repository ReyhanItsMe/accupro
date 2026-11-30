/** Backup manual browser JSON; UI auto-backup/cloud menunggu Rust & login Google nyata. */
import { useState } from 'react'
import { Link } from 'react-router'
import { FiDownload, FiFolder, FiHardDrive, FiCloud, FiClock, FiImage, FiDatabase } from 'react-icons/fi'
import Button from '../../components/atoms/Button.jsx'
import Select from '../../components/atoms/Select.jsx'
import FilePicker from '../../components/atoms/FilePicker.jsx'
import ConfirmDialog from '../../components/atoms/ConfirmDialog.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import SettingsHeader from '../../components/molecules/SettingsHeader.jsx'
import { useAsyncData } from '../../hooks/useAsyncData.js'
import { useSettings } from '../../hooks/useSettings.js'
import { updateSettings } from '../../services/settingsService.js'
import { saveBackupFile, readBackupFile, restoreBackup, storageUsage, formatBytes } from '../../services/backupService.js'
import { showToast } from '../../hooks/useToast.js'

export default function StoragePage() {
  const settings = useSettings()
  const usage = useAsyncData(storageUsage)
  const [pending, setPending] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function backup() {
    setError(''); setBusy(true)
    try { const mode = await saveBackupFile(); showToast(mode === 'folder' ? 'Backup JSON disimpan ke folder pilihan' : 'Backup JSON diunduh ke folder unduhan') }
    catch (err) { if (err.name !== 'AbortError') setError(err.message || 'Gagal menyimpan backup.') }
    finally { setBusy(false) }
  }
  async function selectFile(file) {
    if (!file) return
    setBusy(true); setError('')
    try { setPending(await readBackupFile(file)) }
    catch (err) { setError(err.message || 'Gagal membaca backup.') }
    finally { setBusy(false) }
  }
  function confirmRestore() {
    if (!pending) return
    try { restoreBackup(pending); setPending(null); usage.refresh(); setError(''); showToast('Data dipulihkan. Buka ulang halaman lain agar datanya segar.') }
    catch (err) { setError(err.message || 'Gagal memulihkan backup.'); setPending(null) }
  }
  function setIntervalValue(value) {
    try { updateSettings({ autoBackup: { ...settings.autoBackup, interval: value } }); showToast('Pilihan jadwal disimpan (belum aktif)') }
    catch { setError('Gagal menyimpan pilihan jadwal.') }
  }
  return <div className="space-y-5">
    <SettingsHeader title="Backup & Restore" subtitle="Kelola data lokal dan rencana cadangan otomatis." />
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiHardDrive className="text-blue-700" aria-hidden /><h2 className="font-semibold">Penggunaan Penyimpanan</h2></div>
      {usage.isLoading ? <Skeleton className="h-20 w-full rounded-xl" /> : <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-blue-50 p-3"><FiDatabase className="mb-1 text-blue-700" aria-hidden /><p className="text-xs text-slate-500">Data lokal AccuPro</p><p className="font-semibold tabular-nums">{formatBytes(usage.data?.appBytes ?? null)}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><FiHardDrive className="mb-1 text-slate-600" aria-hidden /><p className="text-xs text-slate-500">Estimasi seluruh origin</p><p className="font-semibold tabular-nums">{formatBytes(usage.data?.originBytes ?? null)}</p></div>
      </div>}
      <p className="flex items-center gap-1 text-xs text-slate-500"><FiImage aria-hidden /> Nota/foto tersimpan: 0 · pratinjau struk belum disimpan permanen.</p>
      <p className="text-xs text-slate-500">Angka data lokal adalah perkiraan ukuran teks JSON; penggunaan origin dari browser dapat mencakup cache. Ukuran SQLite/nota asli dalam MB/GB menunggu Rust.</p>
    </section>
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiFolder className="text-blue-700" aria-hidden /><h2 className="font-semibold">Backup manual</h2></div>
      <p className="text-sm text-slate-600">Simpan JSON berisi jurnal, catatan keuangan, profil usaha, preferensi, rancangan saldo awal, urutan menu dan cache kurs.</p>
      <Button onClick={backup} disabled={busy}><FiDownload aria-hidden />{busy ? 'Memproses…' : 'Simpan JSON'}</Button>
      <p className="text-xs text-slate-500">Jika perangkat mendukung dialog Simpan Sebagai, pilih folder dan nama file. Jika tidak, file masuk folder Unduhan. Tidak mencakup sesi login, PIN, token, atau foto struk yang belum disimpan.</p>
    </section>
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiClock className="text-blue-700" aria-hidden /><h2 className="font-semibold">Auto Backup</h2><span className="ml-auto rounded-full bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-700">Belum aktif</span></div>
      <Select id="backup-interval" label="Rencana frekuensi" value={settings.autoBackup.interval} onChange={e => setIntervalValue(e.target.value)}><option value="daily">Setiap hari</option><option value="weekly">Setiap minggu</option><option value="monthly">Setiap bulan</option></Select>
      <Button variant="secondary" disabled><FiFolder aria-hidden /> Pilih folder otomatis</Button>
      <p className="text-xs text-slate-500">Jadwal hanya preferensi tersimpan, belum berjalan. Memilih folder, izin akses, dan scheduler background harus ditangani Rust; browser tidak dapat menjanjikan backup saat aplikasi tertutup.</p>
    </section>
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiDownload className="text-blue-700" aria-hidden /><h2 className="font-semibold">Restore dari file</h2></div>
      <p className="text-sm text-slate-600">Pilih JSON dari Files/berkas perangkat (termasuk backup versi 0.8–0.9). Data lokal saat ini akan ditimpa setelah konfirmasi.</p>
      <FilePicker label={busy ? 'Memeriksa…' : 'Pilih file JSON'} accept=".json,application/json" disabled={busy} onChange={selectFile} />
    </section>
    <Link to="/settings/cloud" className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm font-semibold shadow-sm transition-colors hover:bg-blue-50"><span className="flex items-center gap-2"><FiCloud className="text-blue-700" aria-hidden /> Backup/restore dari Google Drive</span><span className="shrink-0 text-xs font-normal text-amber-700">Native nanti →</span></Link>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {pending && <ConfirmDialog title="Pulihkan JSON?" description="Jurnal, catatan, profil usaha, setelan & rancangan saldo awal lokal akan diganti isi backup. Tidak menyentuh akun server atau Google Drive. Pastikan file berasal dari sumber tepercaya." confirmLabel="Pulihkan data" danger onClose={() => setPending(null)} onConfirm={confirmRestore} />}
  </div>
}
