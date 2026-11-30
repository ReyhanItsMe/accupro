/** Backup manual browser JSON; UI auto-backup/cloud menunggu Rust & lisensi offline. */
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { FiDownload, FiFolder, FiHardDrive, FiClock, FiImage, FiDatabase } from 'react-icons/fi'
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
import { isRealBackend, callBackend } from '../../services/tauriBridge.js'
import { refreshSecurity, useSecurity } from '../../hooks/useSecurity.js'

export default function StoragePage() {
  const settings = useSettings()
  const { status: securityStatus } = useSecurity()
  const pinRequired = securityStatus?.configured === true
  const usage = useAsyncData(storageUsage)
  const [pending, setPending] = useState(null)
  const [jsonPin, setJsonPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dbInfo, setDbInfo] = useState(null)
  const [dbPending, setDbPending] = useState(null)
  const [restorePin, setRestorePin] = useState('')
  const [dbBusy, setDbBusy] = useState(false)
  useEffect(() => {
    if (!isRealBackend()) return undefined
    let active = true
    callBackend('get_storage_info').then(info => { if (active) setDbInfo(info) }).catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [])
  async function dbBackup() {
    setDbBusy(true); setError('')
    try { const file = await callBackend('backup_database'); setDbInfo(await callBackend('get_storage_info')); showToast(`Backup SQLite tersimpan: ${file}`) }
    catch (err) { setError(err.message || 'Backup SQLite gagal.') }
    finally { setDbBusy(false) }
  }
  async function dbRestore() {
    if (!dbPending || (pinRequired && !restorePin)) return
    setDbBusy(true); setError('')
    try { await callBackend('restore_database', { backup_filename: dbPending, pin: restorePin }); setRestorePin(''); await refreshSecurity(); showToast(pinRequired ? 'Database dipulihkan; buka kembali dengan PIN.' : 'Database dipulihkan.'); setDbPending(null) }
    catch (err) { setError(err.message || 'Restore SQLite gagal.'); setDbPending(null); setRestorePin(''); void refreshSecurity().catch(() => {}) }
    finally { setDbBusy(false) }
  }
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
  async function confirmRestore() {
    if (!pending) return
    try {
      if (pinRequired) await callBackend('unlock_pin', { pin: jsonPin })
      setJsonPin('')
      restoreBackup(pending); setPending(null); usage.refresh(); setError(''); showToast('Data dipulihkan. Buka ulang halaman lain agar datanya segar.') }
    catch (err) { setError(err.message || 'Gagal memulihkan backup.'); setPending(null); setJsonPin(''); void refreshSecurity().catch(() => {}) }
  }
  function setIntervalValue(value) {
    try { updateSettings({ autoBackup: { ...settings.autoBackup, interval: value } }); showToast('Pilihan jadwal disimpan (belum aktif)') }
    catch { setError('Gagal menyimpan pilihan jadwal.') }
  }
  return <div className="space-y-5">
    <SettingsHeader title="Backup & Restore" subtitle="Kelola data lokal dan rencana cadangan otomatis." />
    {isRealBackend() && <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Penting: backup/restore JSON di halaman ini hanya mencakup data browser. Jurnal SQLite tidak masuk backup/restore JSON browser. Gunakan fitur backup SQLite terpisah di bawah; jangan campur kedua jenis backup.</p>}
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiHardDrive className="text-blue-700" aria-hidden /><h2 className="font-semibold">Penggunaan Penyimpanan</h2></div>
      {usage.isLoading ? <Skeleton className="h-20 w-full rounded-xl" /> : <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-blue-50 p-3"><FiDatabase className="mb-1 text-blue-700" aria-hidden /><p className="text-xs text-slate-500">Data lokal AccuPro</p><p className="font-semibold tabular-nums">{formatBytes(usage.data?.appBytes ?? null)}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><FiHardDrive className="mb-1 text-slate-600" aria-hidden /><p className="text-xs text-slate-500">Estimasi seluruh origin</p><p className="font-semibold tabular-nums">{formatBytes(usage.data?.originBytes ?? null)}</p></div>
      </div>}
      <p className="flex items-center gap-1 text-xs text-slate-500"><FiImage aria-hidden /> Nota/foto tersimpan: 0 · pratinjau struk belum disimpan permanen.</p>
      <p className="text-xs text-slate-500">Angka data lokal adalah perkiraan ukuran teks JSON; penggunaan origin dapat mencakup cache. {dbInfo ? `File utama SQLite: ${formatBytes(dbInfo.db_size_bytes)} (belum termasuk WAL).` : 'Ukuran SQLite belum tersedia tanpa backend.'}</p>
    </section>
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiFolder className="text-blue-700" aria-hidden /><h2 className="font-semibold">Backup manual</h2></div>
      <p className="text-sm text-slate-600">Simpan JSON berisi jurnal demo browser, catatan keuangan browser, profil usaha, preferensi, rancangan saldo awal, urutan menu dan cache kurs. Jurnal SQLite tidak termasuk.</p>
      <Button onClick={backup} disabled={busy}><FiDownload aria-hidden />{busy ? 'Memproses…' : 'Simpan JSON'}</Button>
      <p className="text-xs text-slate-500">Jika perangkat mendukung dialog Simpan Sebagai, pilih folder dan nama file. Jika tidak, file masuk folder Unduhan. Backup JSON browser tidak mencakup database SQLite, token lisensi, atau foto struk yang belum disimpan.</p>
    </section>
    {isRealBackend() && <section className="space-y-3 rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiDatabase className="text-blue-700" aria-hidden /><h2 className="font-semibold">Backup database SQLite (akun & jurnal)</h2></div>
      <p className="text-xs text-slate-600">Backup SQLite disimpan di folder privat aplikasi: {dbInfo?.backup_directory ?? 'Memuat…'}. Backup lama dari folder Android/data/.../files/custom disalin ke sini tanpa menghapus aslinya (salinan lama tetap tidak terenkripsi). Folder privat tidak terlihat di pengelola berkas dan akan hilang saat aplikasi dihapus; ekspor portabel terenkripsi belum tersedia. Jangan menganggap backup internal sebagai satu-satunya cadangan. Restore membuat snapshot sebelum menimpa database aktif.</p>
      <Button disabled={dbBusy} onClick={dbBackup}>{dbBusy ? 'Memproses…' : 'Buat backup SQLite'}</Button>
      <ul className="space-y-2 text-xs">{(dbInfo?.backups ?? []).map(file => <li key={file} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-2"><span className="min-w-0 truncate" title={file}>{file}</span><Button variant="secondary" size="sm" disabled={dbBusy} onClick={() => setDbPending(file)}>Pulihkan</Button></li>)}</ul>
    </section>}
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
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {pending && <ConfirmDialog title="Pulihkan JSON?" description="Hanya data browser yang akan diganti; database SQLite tidak berubah. Pastikan file berasal dari sumber tepercaya." confirmLabel="Pulihkan data" danger onClose={() => { setPending(null); setJsonPin('') }} onConfirm={confirmRestore}>{pinRequired && <label className="mt-3 block text-sm font-semibold text-blue-900">PIN untuk restore JSON<input type="password" inputMode="numeric" autoComplete="off" value={jsonPin} onChange={e => setJsonPin(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 p-3" /></label>}</ConfirmDialog>}
    {dbPending && <ConfirmDialog title="Pulihkan database SQLite?" description={`Data akun, jurnal, dan setelan SQLite aktif akan diganti isi ${dbPending}. Status lisensi perangkat tetap dipertahankan; backup keselamatan dibuat lebih dulu. Lanjutkan?`} confirmLabel="Ya, pulihkan SQLite" danger onClose={() => { setDbPending(null); setRestorePin('') }} onConfirm={dbRestore}>{pinRequired && <label className="mt-3 block text-sm font-semibold text-blue-900">PIN untuk restore SQLite<input type="password" inputMode="numeric" autoComplete="off" value={restorePin} onChange={e => setRestorePin(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 p-3" /></label>}</ConfirmDialog>}
  </div>
}
