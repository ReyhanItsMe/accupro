/** Backup manual browser JSON; UI auto-backup/cloud belum aktif. */
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { FiDownload, FiFolder, FiHardDrive, FiClock, FiImage, FiDatabase, FiInfo } from 'react-icons/fi'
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
import { isRealBackend, isTauri, callBackend } from '../../services/tauriBridge.js'
import * as AndroidFs from '../../services/nativeFiles.js'
import { refreshSecurity, useSecurity, withAndroidPicker } from '../../hooks/useSecurity.js'

export default function StoragePage() {
  const settings = useSettings()
  const onAndroid = isTauri() && /Android/i.test(navigator.userAgent)
  const { status: securityStatus } = useSecurity()
  const pinRequired = securityStatus?.configured === true
  const usage = useAsyncData(storageUsage)
  const [pending, setPending] = useState(null)
  const [exportCode, setExportCode] = useState('')
  const [pendingEncrypted, setPendingEncrypted] = useState(null)
  const [importCode, setImportCode] = useState('')
  const [jsonPin, setJsonPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dbInfo, setDbInfo] = useState(null)
  const [dbPending, setDbPending] = useState(null)
  const [restorePin, setRestorePin] = useState('')
  const [dbBusy, setDbBusy] = useState(false)
  const [portableCode, setPortableCode] = useState('')
  const [portableFile, setPortableFile] = useState(null)
  const [portableImportCode, setPortableImportCode] = useState('')
  const [portablePin, setPortablePin] = useState('')
  useEffect(() => {
    if (!isRealBackend()) return undefined
    let active = true
    callBackend('get_storage_info').then(info => { if (active) setDbInfo(info) }).catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [])
  async function dbBackup() {
    setDbBusy(true); setError('')
    try { const file = await callBackend('backup_database'); setDbInfo(await callBackend('get_storage_info')); showToast(`Snapshot database terenkripsi tersimpan: ${file}`) }
    catch (err) { setError(err.message || 'Backup SQLite gagal.') }
    finally { setDbBusy(false) }
  }
  async function exportPortable() {
    setDbBusy(true);setError('')
    try {
      const result = await callBackend('export_portable_database')
      const binary = atob(result.encrypted_data.replace(/-/g, '+').replace(/_/g, '/'))
      const bytes = Uint8Array.from(binary, char => char.charCodeAt(0))
      if (onAndroid) {
        // Android SAF: unlike WebView blob downloads, the URI is actually written.
        const uri = await withAndroidPicker(() => AndroidFs.showSaveFilePicker(result.filename, 'application/octet-stream'))
        if (!uri) return
        await AndroidFs.writeFile(uri, bytes)
        const saved = await AndroidFs.readFile(uri)
        if (saved.length !== bytes.length || saved.some((value, i) => value !== bytes[i])) throw new Error('Verifikasi berkas .apbak gagal; jangan hapus data lokal.')
      } else if (typeof window.showSaveFilePicker === 'function') {
        const file = await window.showSaveFilePicker({ suggestedName: result.filename, types: [{ description: 'AccuPro backup terenkripsi', accept: { 'application/octet-stream': ['.apbak'] } }] })
        const writable = await file.createWritable(); await writable.write(bytes); await writable.close()
      } else {
        const uri = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }))
        const link = document.createElement('a'); link.href = uri; link.download = result.filename
        document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(uri), 10000)
      }
      setPortableCode(result.recovery_code)
      showToast('Ekspor dikirim ke dialog/unduhan. PERIKSA file .apbak benar-benar ada dan dapat dibuka sebelum menghapus data!')
    } catch (err) { if (err.name !== 'AbortError') setError(err.message || 'Ekspor portabel gagal.') }
    finally { setDbBusy(false) }
  }
  async function pickAndroidPortable() {
    setDbBusy(true); setError('')
    try {
      const [uri] = await withAndroidPicker(() => AndroidFs.showOpenFilePicker({ mimeTypes: ['*/*'], multiple: false }))
      if (!uri) return
      const length = await AndroidFs.getFileByteLength(uri)
      if (length > 16_000_100) throw new Error('Backup portabel melebihi batas 16 MB.')
      const data = await AndroidFs.readFile(uri)
      setPortableFile(new File([data], 'backup-portabel.apbak', { type: 'application/octet-stream' }))
    } catch (err) { setError(err.message || String(err)) }
    finally { setDbBusy(false) }
  }
  async function pickAndroidJson() {
    setBusy(true); setError('')
    try {
      const [uri] = await withAndroidPicker(() => AndroidFs.showOpenFilePicker({ mimeTypes: ['*/*'], multiple: false }))
      if (!uri) return
      const length = await AndroidFs.getFileByteLength(uri)
      if (length > 22_000_000) throw new Error('Backup JSON terlalu besar.')
      await selectFile(new File([await AndroidFs.readFile(uri)], 'backup-browser.apjson', { type: 'application/json' }))
    } catch (err) { setError(err.message || String(err)) }
    finally { setBusy(false) }
  }
  async function importPortable() {
    if (!portableFile || !portableImportCode || (pinRequired && !portablePin)) return
    setDbBusy(true);setError('')
    try {
      if (portableFile.size > 16_000_000 + 100) throw new Error('Backup portabel melebihi batas 16 MB.')
      const buffer = new Uint8Array(await portableFile.arrayBuffer())
      let binary = ''; for (let offset = 0; offset < buffer.length; offset += 8192) binary += String.fromCharCode(...buffer.subarray(offset, offset + 8192))
      const encrypted_data = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
      await callBackend('import_portable_database', { encrypted_data, recovery_code: portableImportCode.trim(), pin: portablePin })
      setPortableFile(null);setPortableImportCode('');setPortablePin('');await refreshSecurity()
      showToast('Data pembukuan dipulihkan. Lisensi perangkat ini tetap digunakan.')
    } catch (err) { setError(err.message || 'Impor portabel gagal.'); void refreshSecurity().catch(() => {}) }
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
    try { const result = await saveBackupFile(); setExportCode(result.recoveryCode); showToast(result.mode === 'folder' ? 'Backup JSON terenkripsi disimpan; salin kode pemulihannya.' : 'Backup JSON terenkripsi diunduh; salin kode pemulihannya.') }
    catch (err) { if (err.name !== 'AbortError') setError(err.message || 'Gagal menyimpan backup.') }
    finally { setBusy(false) }
  }
  async function selectFile(file) {
    if (!file) return
    setBusy(true); setError('')
    try { setPendingEncrypted(null); setPending(await readBackupFile(file)) }
    catch (err) { if (err.message?.includes('kode pemulihan backup JSON')) { setPendingEncrypted(file); setImportCode('') } else setError(err.message || 'Gagal membaca backup.') }
    finally { setBusy(false) }
  }
  async function importEncrypted() {
    if (!pendingEncrypted || !importCode) return
    setBusy(true); setError('')
    try { setPending(await readBackupFile(pendingEncrypted, importCode)); setPendingEncrypted(null); setImportCode('') }
    catch (err) { setError(err.message || 'Gagal membuka backup.') }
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
    <SettingsHeader title="Backup & Restore" subtitle="Pilih cadangan browser atau pembukuan SQLite sesuai data yang ingin diamankan." />
    {isRealBackend() && <section role="note" aria-label="Jenis backup AccuPro" className="space-y-3 rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-950"><div className="flex items-center gap-2"><FiInfo className="shrink-0 text-blue-700" aria-hidden /><h2 className="font-semibold">Pilih cadangan sesuai data</h2></div><div className="grid gap-3 sm:grid-cols-2"><div><strong>JSON browser</strong><p className="mt-1 text-xs leading-relaxed text-blue-900">Jurnal demo/localStorage, preferensi, dan arsip browser. Tidak berisi jurnal Go/SQLite.</p></div><div><strong>SQLite / .apbak</strong><p className="mt-1 text-xs leading-relaxed text-blue-900">Akun, jurnal, subledger, dan transaksi modul. Gunakan opsi terenkripsi di halaman ini.</p><a href="#sqlite-backup" className="mt-1 inline-block text-xs font-semibold text-blue-800 underline">Lihat backup pembukuan ↓</a></div></div></section>}
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiHardDrive className="text-blue-700" aria-hidden /><h2 className="font-semibold">Penggunaan Penyimpanan</h2></div>
      {usage.isLoading ? <Skeleton className="h-20 w-full rounded-xl" /> : <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-blue-50 p-3"><FiDatabase className="mb-1 text-blue-700" aria-hidden /><p className="text-xs text-slate-500">Data lokal AccuPro</p><p className="font-semibold tabular-nums">{formatBytes(usage.data?.appBytes ?? null)}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><FiHardDrive className="mb-1 text-slate-600" aria-hidden /><p className="text-xs text-slate-500">Estimasi seluruh origin</p><p className="font-semibold tabular-nums">{formatBytes(usage.data?.originBytes ?? null)}</p></div>
      </div>}
      <p className="flex items-center gap-1 text-xs text-slate-500"><FiImage aria-hidden /> Nota/foto tersimpan: 0 · pratinjau struk belum disimpan permanen.</p>
      <p className="text-xs text-slate-500">Angka data lokal adalah perkiraan ukuran teks JSON; penggunaan origin dapat mencakup cache. {dbInfo ? `File utama SQLite: ${formatBytes(dbInfo.db_size_bytes)} (belum termasuk WAL).` : 'Ukuran SQLite belum tersedia tanpa backend.'}</p>
    </section>
    <section id="browser-backup" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiFolder className="text-blue-700" aria-hidden /><h2 className="font-semibold">Backup JSON browser</h2></div>
      <p className="text-sm text-slate-600">Simpan JSON terenkripsi berisi jurnal demo browser, catatan keuangan browser, profil usaha, preferensi, rancangan saldo awal, urutan menu dan cache kurs. Jurnal SQLite tidak termasuk.</p>
      <Button onClick={backup} disabled={busy}><FiDownload aria-hidden />{busy ? 'Memproses…' : 'Simpan JSON'}</Button>
      {exportCode && <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"><strong>Simpan kode pemulihan file JSON ini sekarang (hanya ditampilkan sekali):</strong><code className="mt-2 block select-all break-all font-bold tracking-wide">{exportCode}</code><p className="mt-2 text-xs">File tidak dapat dipulihkan tanpa kode ini. Jangan simpan kode dalam file backup yang sama.</p><button type="button" className="mt-3 rounded-lg bg-blue-600 px-3 py-2 font-semibold text-white" onClick={() => setExportCode('')}>Saya sudah menyimpannya</button></div>}
      <p className="text-xs text-slate-500">Jika perangkat mendukung dialog Simpan Sebagai, pilih folder dan nama file. Jika tidak, file masuk folder Unduhan. Backup JSON browser tidak mencakup database SQLite, token lisensi, atau foto struk yang belum disimpan.</p>
    </section>
    {isRealBackend() && <section id="sqlite-backup" className="space-y-3 rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiDatabase className="text-blue-700" aria-hidden /><h2 className="font-semibold">Snapshot database terenkripsi (akun & jurnal)</h2></div>
      <p className="text-xs text-slate-600">Backup terenkripsi disimpan di folder privat aplikasi: {dbInfo?.backup_directory ?? 'Memuat…'}. Backup baru v0.20 terenkripsi dengan kunci perangkat. Backup .db lama tetap berada di lokasi lamanya dan belum dienkripsi; jangan bagikan berkas lama. Folder privat tidak terlihat di pengelola berkas dan akan hilang saat aplikasi dihapus; gunakan ekspor portabel terenkripsi di bawah. Jangan menganggap backup internal sebagai satu-satunya cadangan. Restore membuat snapshot sebelum menimpa database aktif.</p>
      <Button disabled={dbBusy} onClick={dbBackup}>{dbBusy ? 'Memproses…' : 'Buat snapshot terenkripsi'}</Button>
      <ul className="space-y-2 text-xs">{(dbInfo?.backups ?? []).map(file => <li key={file} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-2"><span className="min-w-0 truncate" title={file}>{file}</span><Button variant="secondary" size="sm" disabled={dbBusy} onClick={() => setDbPending(file)}>Pulihkan</Button></li>)}</ul>
    </section>}
    {isRealBackend() && <section className="space-y-3 rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
      <h2 className="font-semibold text-blue-900">Ekspor / impor portabel terenkripsi (pembukuan SQLite)</h2>
      <p className="text-xs text-slate-600">Backup internal terikat kunci HP ini dan hilang saat uninstall. Ekspor portabel memakai kode acak berbeda setiap kali. Simpan file .apbak dan kode pemulihannya terpisah. HP tujuan memerlukan lisensi sendiri. Batas sementara: 16 MB. Periksa benar-benar apakah berkas berhasil tersimpan di Android sebelum menghapus aplikasi.</p>
      <Button disabled={dbBusy} onClick={exportPortable}>Ekspor portabel terenkripsi</Button>
      {portableCode && <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm"><strong>Kode pemulihan EKSPOR INI — simpan sekarang:</strong><code className="mt-2 block select-all break-all font-bold">{portableCode}</code><button type="button" className="mt-3 rounded-lg bg-blue-600 px-3 py-2 font-semibold text-white" onClick={() => setPortableCode('')}>Sudah disimpan</button></div>}
      {onAndroid ? <Button variant="secondary" disabled={dbBusy} onClick={pickAndroidPortable}>Pilih .apbak melalui Berkas Android</Button> : <FilePicker label="Pilih backup portabel .apbak dari HP lain" accept=".apbak,application/octet-stream" disabled={dbBusy} onChange={setPortableFile} />}
      {portableFile && <div className="space-y-2 rounded-xl bg-blue-50 p-3 text-sm"><p>{portableFile.name}</p><label className="block">Kode pemulihan file ini<input value={portableImportCode} onChange={e => setPortableImportCode(e.target.value)} autoComplete="off" className="mt-1 w-full rounded-lg border border-blue-200 p-3 font-mono" /></label>{pinRequired && <label className="block">PIN aplikasi saat ini<input type="password" inputMode="numeric" autoComplete="off" value={portablePin} onChange={e => setPortablePin(e.target.value)} className="mt-1 w-full rounded-lg border border-blue-200 p-3" /></label>}<Button variant="secondary" disabled={dbBusy || !portableImportCode || (pinRequired && !portablePin)} onClick={importPortable}>Impor pembukuan terenkripsi</Button></div>}
    </section>}
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiClock className="text-blue-700" aria-hidden /><h2 className="font-semibold">Auto Backup</h2><span className="ml-auto rounded-full bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-700">Belum aktif</span></div>
      <Select id="backup-interval" label="Rencana frekuensi" value={settings.autoBackup.interval} onChange={e => setIntervalValue(e.target.value)}><option value="daily">Setiap hari</option><option value="weekly">Setiap minggu</option><option value="monthly">Setiap bulan</option></Select>
      <Button variant="secondary" disabled><FiFolder aria-hidden /> Pilih folder otomatis</Button>
      <p className="text-xs text-slate-500">Jadwal hanya preferensi tersimpan, belum berjalan. Memilih folder, izin akses, dan scheduler background harus ditangani layanan native; browser tidak dapat menjanjikan backup saat aplikasi tertutup.</p>
    </section>
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiDownload className="text-blue-700" aria-hidden /><h2 className="font-semibold">Restore JSON browser</h2></div>
      <p className="text-sm text-slate-600">Pilih JSON dari Files/berkas perangkat (termasuk backup versi 0.8–0.9). Data lokal saat ini akan ditimpa setelah konfirmasi.</p>
      {onAndroid ? <Button variant="secondary" disabled={busy} onClick={pickAndroidJson}>Pilih JSON melalui Berkas Android</Button> : <FilePicker label={busy ? 'Memeriksa…' : 'Pilih file JSON'} accept=".json,.apjson,application/json" disabled={busy} onChange={selectFile} />}
    </section>
    {pendingEncrypted && <section className="space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm"><label className="block font-semibold">Kode pemulihan file JSON terenkripsi<input type="text" autoComplete="off" autoCapitalize="off" spellCheck={false} value={importCode} onChange={e => setImportCode(e.target.value)} className="mt-1 w-full rounded-lg border border-blue-200 p-3 font-mono" /></label><button type="button" disabled={busy || !importCode} onClick={importEncrypted} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-50">Buka backup terenkripsi</button><button type="button" onClick={() => { setPendingEncrypted(null); setImportCode('') }} className="ml-3 font-semibold text-blue-700">Batal</button></section>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {pending && <ConfirmDialog title="Pulihkan JSON?" description="Hanya data browser yang akan diganti; database SQLite tidak berubah. Pastikan file berasal dari sumber tepercaya." confirmLabel="Pulihkan data" danger onClose={() => { setPending(null); setJsonPin('') }} onConfirm={confirmRestore}>{pinRequired && <label className="mt-3 block text-sm font-semibold text-blue-900">PIN untuk restore JSON<input type="password" inputMode="numeric" autoComplete="off" value={jsonPin} onChange={e => setJsonPin(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 p-3" /></label>}</ConfirmDialog>}
    {dbPending && <ConfirmDialog title="Pulihkan database SQLite?" description={`Data akun, jurnal, dan setelan SQLite aktif akan diganti isi ${dbPending}. Status lisensi perangkat tetap dipertahankan; backup keselamatan dibuat lebih dulu. Lanjutkan?`} confirmLabel="Ya, pulihkan SQLite" danger onClose={() => { setDbPending(null); setRestorePin('') }} onConfirm={dbRestore}>{pinRequired && <label className="mt-3 block text-sm font-semibold text-blue-900">PIN untuk restore SQLite<input type="password" inputMode="numeric" autoComplete="off" value={restorePin} onChange={e => setRestorePin(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 p-3" /></label>}</ConfirmDialog>}
  </div>
}
