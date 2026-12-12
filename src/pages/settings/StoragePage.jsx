/** Cadangan manual (file lokal dan pindah HP) serta pengingat cadangan berkala. */
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { FiDownload, FiFolder, FiHardDrive, FiClock, FiImage, FiDatabase, FiInfo, FiBell, FiRefreshCw, FiCloud } from 'react-icons/fi'
import Button from '../../components/atoms/Button.jsx'
import Select from '../../components/atoms/Select.jsx'
import FilePicker from '../../components/atoms/FilePicker.jsx'
import ConfirmDialog from '../../components/atoms/ConfirmDialog.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import Switch from '../../components/atoms/Switch.jsx'
import SettingsHeader from '../../components/molecules/SettingsHeader.jsx'
import { useAsyncData } from '../../hooks/useAsyncData.js'
import { saveBackupFile, readBackupFile, restoreBackup, storageUsage, formatBytes } from '../../services/backupService.js'
import { connectGoogleDrive, disconnectGoogleDrive, driveClient, driveFileName, googleDriveConfigured, googleDriveWebSupported, readConnectedAccount } from '../../services/googleDrive.js'
import { AUTO_BACKUP_INTERVALS, isAutoBackupDue, readAutoBackupSettings, runAutoBackupIfDue, writeAutoBackupSettings } from '../../services/autoBackup.js'
import { getLocalNotificationSettings, getNotificationPermissionState, registerBackupCompleted, syncLocalNotifications, updateLocalNotificationSettings } from '../../services/localNotifications.js'
import { showToast } from '../../hooks/useToast.js'
import { isRealBackend, isTauri, callBackend } from '../../services/tauriBridge.js'
import * as AndroidFs from '../../services/nativeFiles.js'
import { refreshSecurity, useSecurity, withAndroidPicker } from '../../hooks/useSecurity.js'
import FormHelp from '../../components/molecules/FormHelp.jsx'

export default function StoragePage() {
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
  const [reminder, setReminder] = useState(null)
  const [autoBackup, setAutoBackup] = useState(() => readAutoBackupSettings())
  const [autoBusy, setAutoBusy] = useState(false)
  const [drive, setDrive] = useState(() => readConnectedAccount())
  const [driveList, setDriveList] = useState(null)
  const [driveBusy, setDriveBusy] = useState(false)
  const [driveCode, setDriveCode] = useState('')
  const [driveStatus, setDriveStatus] = useState('')
  const [driveError, setDriveError] = useState('')
  const [notifPermission, setNotifPermission] = useState('')
  const [savingReminder, setSavingReminder] = useState(false)
  useEffect(() => {
    let active = true
    getLocalNotificationSettings().then(value => { if (active) setReminder(value) }).catch(() => {})
    getNotificationPermissionState().then(value => { if (active) setNotifPermission(value) }).catch(() => {})
    return () => { active = false }
  }, [])
  useEffect(() => {
    if (!isRealBackend()) return undefined
    let active = true
    callBackend('get_storage_info').then(info => { if (active) setDbInfo(info) }).catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [])
  async function dbBackup() {
    setDbBusy(true); setError('')
    try {
      const file = await callBackend('backup_database')
      setDbInfo(await callBackend('get_storage_info'))
      await registerBackupCompleted().catch(() => {})
      void syncLocalNotifications({ appLocked: false }).catch(() => {})
      showToast(`Cadangan pembukuan tersimpan di HP ini: ${file}`)
    }
    catch (err) { setError(err.message || 'Gagal membuat cadangan pembukuan di HP ini.') }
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
        if (saved.length !== bytes.length || saved.some((value, i) => value !== bytes[i])) throw new Error('File cadangan belum tersimpan dengan benar. Jangan hapus data di HP ini.')
      } else if (typeof window.showSaveFilePicker === 'function') {
        const file = await window.showSaveFilePicker({ suggestedName: result.filename, types: [{ description: 'File cadangan AccuPro', accept: { 'application/octet-stream': ['.apbak'] } }] })
        const writable = await file.createWritable(); await writable.write(bytes); await writable.close()
      } else {
        const uri = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }))
        const link = document.createElement('a'); link.href = uri; link.download = result.filename
        document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(uri), 10000)
      }
      await registerBackupCompleted().catch(() => {})
      void syncLocalNotifications({ appLocked: false }).catch(() => {})
      setPortableCode(result.recovery_code)
      showToast('Periksa file cadangan .apbak sudah tersimpan sebelum menghapus aplikasi dari HP lama.')
    } catch (err) { if (err.name !== 'AbortError') setError(err.message || 'Gagal membuat file cadangan untuk pindah HP.') }
    finally { setDbBusy(false) }
  }
  async function pickAndroidPortable() {
    setDbBusy(true); setError('')
    try {
      const [uri] = await withAndroidPicker(() => AndroidFs.showOpenFilePicker({ mimeTypes: ['*/*'], multiple: false }))
      if (!uri) return
      const length = await AndroidFs.getFileByteLength(uri)
      if (length > 16_000_100) throw new Error('File cadangan lebih besar dari batas 16 MB.')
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
      if (length > 22_000_000) throw new Error('File cadangan data tambahan terlalu besar.')
      await selectFile(new File([await AndroidFs.readFile(uri)], 'backup-browser.apjson', { type: 'application/json' }))
    } catch (err) { setError(err.message || String(err)) }
    finally { setBusy(false) }
  }
  async function importPortable() {
    if (!portableFile || !portableImportCode || (pinRequired && !portablePin)) return
    setDbBusy(true);setError('')
    try {
      if (portableFile.size > 16_000_000 + 100) throw new Error('File cadangan lebih besar dari batas 16 MB.')
      const buffer = new Uint8Array(await portableFile.arrayBuffer())
      let binary = ''; for (let offset = 0; offset < buffer.length; offset += 8192) binary += String.fromCharCode(...buffer.subarray(offset, offset + 8192))
      const encrypted_data = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
      await callBackend('import_portable_database', { encrypted_data, recovery_code: portableImportCode.trim(), pin: portablePin })
      setPortableFile(null);setPortableImportCode('');setPortablePin('');await refreshSecurity()
      showToast('Pembukuan berhasil dipulihkan.')
    } catch (err) { setError(err.message || 'Gagal memulihkan pembukuan dari file cadangan.'); void refreshSecurity().catch(() => {}) }
    finally { setDbBusy(false) }
  }
  async function dbRestore() {
    if (!dbPending || (pinRequired && !restorePin)) return
    setDbBusy(true); setError('')
    try { await callBackend('restore_database', { backup_filename: dbPending, pin: restorePin }); setRestorePin(''); await refreshSecurity(); showToast(pinRequired ? 'Pembukuan berhasil dipulihkan. Buka AccuPro kembali dengan PIN.' : 'Pembukuan berhasil dipulihkan.'); setDbPending(null) }
    catch (err) { setError(err.message || 'Gagal memulihkan pembukuan dari cadangan.'); setDbPending(null); setRestorePin(''); void refreshSecurity().catch(() => {}) }
    finally { setDbBusy(false) }
  }
  async function backup() {
    setError(''); setBusy(true)
    try { const result = await saveBackupFile(); setExportCode(result.recoveryCode); showToast(result.mode === 'folder' ? 'File cadangan data tambahan tersimpan. Simpan kode pemulihannya.' : 'File cadangan data tambahan diunduh. Simpan kode pemulihannya.') }
    catch (err) { if (err.name !== 'AbortError') setError(err.message || 'Gagal menyimpan file cadangan data tambahan.') }
    finally { setBusy(false) }
  }
  async function selectFile(file) {
    if (!file) return
    setBusy(true); setError('')
    try { setPendingEncrypted(null); setPending(await readBackupFile(file)) }
    catch (err) { if (err.message?.includes('kode pemulihan untuk membuka file ini')) { setPendingEncrypted(file); setImportCode('') } else setError(err.message || 'Gagal membaca file cadangan.') }
    finally { setBusy(false) }
  }
  async function importEncrypted() {
    if (!pendingEncrypted || !importCode) return
    setBusy(true); setError('')
    try { setPending(await readBackupFile(pendingEncrypted, importCode)); setPendingEncrypted(null); setImportCode('') }
    catch (err) { setError(err.message || 'Kode pemulihan salah atau file cadangan rusak.') }
    finally { setBusy(false) }
  }
  async function confirmRestore() {
    if (!pending) return
    try {
      if (pinRequired) await callBackend('unlock_pin', { pin: jsonPin })
      setJsonPin('')
      restoreBackup(pending); setPending(null); usage.refresh(); setError(''); showToast('Data tambahan berhasil dipulihkan. Buka kembali halaman lain untuk melihat perubahannya.') }
    catch (err) { setError(err.message || 'Gagal memulihkan data tambahan.'); setPending(null); setJsonPin(''); void refreshSecurity().catch(() => {}) }
  }
  async function connectDrive() {
    setDriveBusy(true); setDriveError('')
    try {
      const account = await connectGoogleDrive({ onStatus: setDriveStatus })
      setDrive(account)
      setDriveList(await driveClient().list())
    } catch (err) { setDriveError(err.message || 'Gagal masuk ke Google Drive.') }
    finally { setDriveBusy(false); setDriveStatus('') }
  }
  async function disconnectDrive() {
    await disconnectGoogleDrive()
    setDrive(null); setDriveList(null); setDriveCode('')
  }
  async function refreshDriveList() {
    setDriveBusy(true); setDriveError('')
    try { setDriveList(await driveClient().list()) }
    catch (err) { setDriveError(err.message || 'Gagal memuat daftar Google Drive.') }
    finally { setDriveBusy(false); setDriveStatus('') }
  }
  async function backupToDrive() {
    setDriveBusy(true); setDriveError('')
    try {
      const result = await callBackend('export_portable_database')
      const binary = atob(result.encrypted_data.replace(/-/g, '+').replace(/_/g, '/'))
      const bytes = Uint8Array.from(binary, char => char.charCodeAt(0))
      await driveClient().upload(bytes, driveFileName())
      setDriveCode(result.recovery_code)
      setDriveList(await driveClient().list())
      await registerBackupCompleted().catch(() => {})
      showToast('Cadangan tersimpan di Google Drive. Simpan kode pemulihannya.')
    } catch (err) { setDriveError(err.message || 'Gagal menyimpan cadangan ke Google Drive.') }
    finally { setDriveBusy(false); setDriveStatus('') }
  }
  async function restoreFromDrive(file) {
    setDriveBusy(true); setDriveError('')
    try {
      const bytes = await driveClient().download(file.id)
      setPortableFile(new File([bytes], file.name, { type: 'application/octet-stream' }))
      showToast('File dari Google Drive siap. Masukkan kode pemulihannya di bagian "Pindahkan pembukuan ke HP lain".')
    } catch (err) { setDriveError(err.message || 'Gagal mengunduh cadangan dari Google Drive.') }
    finally { setDriveBusy(false); setDriveStatus('') }
  }
  async function deleteFromDrive(file) {
    setDriveBusy(true); setDriveError('')
    try {
      await driveClient().remove(file.id)
      setDriveList(list => (list ?? []).filter(item => item.id !== file.id))
    } catch (err) { setDriveError(err.message || 'Gagal menghapus cadangan di Google Drive.') }
    finally { setDriveBusy(false); setDriveStatus('') }
  }
  function saveAutoBackup(patch) {
    setAutoBackup(writeAutoBackupSettings({ ...autoBackup, ...patch }))
  }
  async function runAutoNow() {
    setAutoBusy(true); setError('')
    try {
      const result = await runAutoBackupIfDue({ now: Date.now(), platformReady: true })
      setAutoBackup(readAutoBackupSettings())
      if (result.status === 'failed') setError(`Cadangan otomatis gagal: ${result.error}`)
      else if (result.status === 'not-due') showToast('Jadwal belum lewat. Cadangan berikutnya sesuai pilihan jadwal.')
      else if (result.status === 'done') showToast('Cadangan otomatis dibuat di HP ini.')
    } finally { setAutoBusy(false) }
  }
  async function saveReminder(patch) {
    setError(''); setSavingReminder(true)
    try {
      const updated = await updateLocalNotificationSettings(patch)
      setReminder(updated)
      void syncLocalNotifications({ appLocked: false }).catch(() => {})
      showToast(patch.backupReminders === false ? 'Pengingat cadangan dimatikan.' : 'Pengingat cadangan tersimpan.')
    } catch { setError('Gagal menyimpan pengingat cadangan.') }
    finally { setSavingReminder(false) }
  }
  return <div className="space-y-5">
    <SettingsHeader dataTour="storage-page" title="Cadangkan & Pulihkan" subtitle="Pilih cadangan data tambahan atau cadangan seluruh pembukuan." />
    {isRealBackend() && <section role="note" aria-label="Jenis cadangan AccuPro" className="space-y-3 rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-950"><div className="flex items-center gap-2"><FiInfo className="shrink-0 text-blue-700" aria-hidden /><h2 className="font-semibold">Pilih jenis cadangan</h2></div><div className="grid gap-3 sm:grid-cols-2"><div><strong>Cadangan data tambahan</strong><p className="mt-1 text-xs leading-relaxed text-blue-900">Menyimpan pengaturan dan catatan lama. Tidak berisi jurnal pembukuan utama.</p></div><div><strong>Cadangan pembukuan</strong><p className="mt-1 text-xs leading-relaxed text-blue-900">Menyimpan akun, jurnal, tagihan, piutang, utang, dan transaksi.</p><a href="#sqlite-backup" className="mt-1 inline-block text-xs font-semibold text-blue-800 underline">Lihat cadangan pembukuan ↓</a></div></div></section>}
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiHardDrive className="text-blue-700" aria-hidden /><h2 className="font-semibold">Penggunaan Penyimpanan</h2></div>
      {usage.isLoading ? <Skeleton className="h-20 w-full rounded-xl" /> : <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-blue-50 p-3"><FiDatabase className="mb-1 text-blue-700" aria-hidden /><p className="text-xs text-slate-500">Data yang dipakai AccuPro</p><p className="font-semibold tabular-nums">{formatBytes(usage.data?.appBytes ?? null)}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><FiHardDrive className="mb-1 text-slate-600" aria-hidden /><p className="text-xs text-slate-500">Perkiraan total penyimpanan</p><p className="font-semibold tabular-nums">{formatBytes(usage.data?.originBytes ?? null)}</p></div>
      </div>}
      <p className="flex items-center gap-1 text-xs text-slate-500"><FiImage aria-hidden /> Nota/foto tersimpan: 0 · pratinjau struk belum disimpan permanen.</p>
      <p className="text-xs text-slate-500">Angka ini hanya perkiraan dan dapat berubah saat aplikasi dipakai. {dbInfo ? `Ukuran pembukuan: ${formatBytes(dbInfo.db_size_bytes)}.` : 'Ukuran pembukuan belum tersedia.'}</p>
    </section>
    <section id="browser-backup" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiFolder className="text-blue-700" aria-hidden /><h2 className="font-semibold">Cadangan data tambahan</h2></div>
      <p className="text-sm text-slate-600">Simpan pengaturan, catatan lama, rancangan saldo awal, dan pilihan tampilan. Cadangan ini tidak berisi jurnal pembukuan utama, invoice, atau tagihan.</p>
      <Button onClick={backup} disabled={busy}><FiDownload aria-hidden />{busy ? 'Memproses…' : 'Simpan cadangan data'}</Button>
      {exportCode && <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"><strong>Simpan kode untuk membuka file ini sekarang. Kode hanya ditampilkan sekali:</strong><code className="mt-2 block select-all break-all font-bold tracking-wide">{exportCode}</code><p className="mt-2 text-xs">File tidak bisa dibuka tanpa kode ini. Simpan kode terpisah dari file cadangan.</p><button type="button" className="mt-3 rounded-lg bg-blue-600 px-3 py-2 font-semibold text-white" onClick={() => setExportCode('')}>Saya sudah menyimpannya</button></div>}
      <p className="text-xs text-slate-500">Pilih lokasi penyimpanan jika diminta. Jika tidak, file masuk ke folder Unduhan. Foto nota sementara tidak ikut.</p>
    </section>
    {isRealBackend() && <section id="sqlite-backup" className="space-y-3 rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiDatabase className="text-blue-700" aria-hidden /><h2 className="font-semibold">Cadangan pembukuan di HP ini</h2></div>
      <p className="text-xs text-slate-600">Cadangan akun dan jurnal tersimpan di area khusus AccuPro pada HP ini. Cadangan ini tidak terlihat di pengelola berkas dan akan ikut terhapus jika aplikasi dihapus. Untuk pindah HP, buat file cadangan di bagian berikut. File cadangan lama mungkin belum terlindungi; jangan membagikannya. Sebelum memulihkan, AccuPro membuat salinan pengaman dari data saat ini.</p>
      <Button disabled={dbBusy} onClick={dbBackup}>{dbBusy ? 'Memproses…' : 'Buat cadangan di HP ini'}</Button>
      <ul className="space-y-2 text-xs">{(dbInfo?.backups ?? []).map(file => <li key={file} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-2"><span className="min-w-0 truncate" title={file}>{file}</span><Button variant="secondary" size="sm" disabled={dbBusy} onClick={() => setDbPending(file)}>Pulihkan</Button></li>)}</ul>
    </section>}
    {isRealBackend() && <section className="space-y-3 rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
      <h2 className="font-semibold text-blue-900">Pindahkan pembukuan ke HP lain</h2>
      <p className="text-xs text-slate-600">Buat file cadangan AccuPro (.apbak) untuk dipindahkan. Simpan file dan kode pemulihannya di tempat terpisah. HP tujuan perlu diaktifkan sendiri. Ukuran maksimal 16 MB. Pastikan file berhasil tersimpan sebelum menghapus aplikasi dari HP lama.</p>
      <Button disabled={dbBusy} onClick={exportPortable}>{dbBusy ? 'Memproses…' : 'Buat file cadangan untuk pindah HP'}</Button>
      {portableCode && <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm"><strong>Simpan kode untuk file cadangan ini sekarang:</strong><code className="mt-2 block select-all break-all font-bold">{portableCode}</code><button type="button" className="mt-3 rounded-lg bg-blue-600 px-3 py-2 font-semibold text-white" onClick={() => setPortableCode('')}>Saya sudah menyimpannya</button></div>}
      {onAndroid ? <Button variant="secondary" disabled={dbBusy} onClick={pickAndroidPortable}>Pilih file cadangan melalui Berkas HP</Button> : <FilePicker label="Pilih file cadangan AccuPro (.apbak)" accept=".apbak,application/octet-stream" disabled={dbBusy} onChange={setPortableFile} />}
      {portableFile && <div className="space-y-2 rounded-xl bg-blue-50 p-3 text-sm"><p>File: {portableFile.name}</p><label className="block">Kode pemulihan file ini<input value={portableImportCode} onChange={e => setPortableImportCode(e.target.value)} autoComplete="off" className="mt-1 w-full rounded-lg border border-blue-200 p-3 font-mono" /></label>{pinRequired && <label className="block">PIN AccuPro saat ini<input type="password" inputMode="numeric" autoComplete="off" value={portablePin} onChange={e => setPortablePin(e.target.value)} className="mt-1 w-full rounded-lg border border-blue-200 p-3" /></label>}<Button variant="secondary" disabled={dbBusy || !portableImportCode || (pinRequired && !portablePin)} onClick={importPortable}>Pulihkan pembukuan</Button></div>}
    </section>}
    {isRealBackend() && <section id="google-drive" aria-labelledby="google-drive-title" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2"><FiCloud className="text-blue-700" aria-hidden /><h2 id="google-drive-title" className="font-semibold">Cadangan ke Google Drive</h2><span className="ml-auto rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600">Opsional</span></div>
      {driveStatus && <p role="status" className="flex items-center gap-2 text-sm text-blue-800"><span className="inline-block size-3 shrink-0 animate-spin rounded-full border-2 border-blue-700 border-t-transparent" aria-hidden />{driveStatus}</p>}
      {driveError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{driveError}</p>}
      {!onAndroid && !googleDriveWebSupported() ? <p className="text-sm text-slate-600">Google Drive tersedia di aplikasi Android.</p>
        : !googleDriveConfigured() ? <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Google Drive belum dikonfigurasi di build ini.</p>
        : !drive ? <>
          <p className="text-sm text-slate-600">Simpan file cadangan terenkripsi ke folder tersembunyi AccuPro di Google Drive. Aplikasi hanya bisa mengakses folder ini, bukan berkas Drive lainnya.</p>
          {!onAndroid && <p className="rounded-xl bg-blue-50 p-3 text-xs text-blue-900">Mode browser (pengembangan): login lewat jendela Google. Origin halaman ini harus terdaftar di "Asal JavaScript yang diotorisasi" pada client Web di Google Cloud.</p>}
          <Button variant="secondary" disabled={driveBusy} onClick={connectDrive}>{driveBusy ? 'Memproses…' : 'Hubungkan Google Drive'}</Button>
        </> : <>
          <p className="text-sm text-slate-700">Terhubung sebagai <strong>{drive.email || 'akun Google'}</strong>.</p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={driveBusy} onClick={backupToDrive}>{driveBusy ? 'Memproses…' : 'Cadangkan sekarang ke Drive'}</Button>
            <Button variant="secondary" disabled={driveBusy} onClick={refreshDriveList}>Muat daftar</Button>
            <Button variant="ghost" disabled={driveBusy} onClick={disconnectDrive}>Putuskan</Button>
          </div>
          {driveCode && <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm"><strong>Simpan kode pemulihan untuk file yang baru diunggah. Kode hanya ditampilkan sekali:</strong><code className="mt-2 block select-all break-all font-bold">{driveCode}</code><button type="button" className="mt-3 rounded-lg bg-blue-600 px-3 py-2 font-semibold text-white" onClick={() => setDriveCode('')}>Saya sudah menyimpannya</button></div>}
          {driveList !== null && (driveList.length === 0
            ? <p className="text-xs text-slate-500">Belum ada cadangan di Google Drive.</p>
            : <ul className="space-y-2 text-xs">{driveList.map(file => <li key={file.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-2">
              <span className="min-w-0 truncate" title={file.name}>{file.name}{file.createdTime ? ` · ${new Date(file.createdTime).toLocaleDateString('id-ID')}` : ''}</span>
              <span className="flex shrink-0 gap-2"><Button variant="secondary" size="sm" disabled={driveBusy} onClick={() => restoreFromDrive(file)}>Unduh untuk dipulihkan</Button><Button variant="ghost" size="sm" disabled={driveBusy} onClick={() => deleteFromDrive(file)}>Hapus</Button></span>
            </li>)}</ul>)}
          <p className="text-xs text-slate-500">File dienkripsi dengan kode pemulihan yang hanya ditampilkan di HP ini. Tanpa kode, file tidak bisa dibuka. Cadangan di Drive tidak dihapus otomatis.</p>
        </>}
    </section>}
    {isRealBackend() && <section id="auto-backup" className="space-y-3 rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2"><FiClock className="text-blue-700" aria-hidden /><h2 className="font-semibold">Cadangan otomatis di HP ini</h2>
        <span className={`ml-auto rounded-full px-2 py-1 text-[10px] font-semibold ${autoBackup.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{autoBackup.enabled ? 'Aktif' : 'Mati'}</span>
      </div>
      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 text-sm font-medium text-slate-800">
        <span>Buat cadangan otomatis</span>
        <Switch checked={autoBackup.enabled} disabled={autoBusy} label="Buat cadangan otomatis" onChange={e => saveAutoBackup({ enabled: e.target.checked })} />
      </label>
      {autoBackup.enabled && <>
        <Select id="auto-backup-interval" label="Seberapa sering" value={String(autoBackup.intervalDays)} disabled={autoBusy} onChange={e => saveAutoBackup({ intervalDays: Number(e.target.value) })}>
          {AUTO_BACKUP_INTERVALS.map(days => <option key={days} value={days}>{days === 1 ? 'Setiap hari' : days === 7 ? 'Setiap minggu' : days === 14 ? 'Setiap 2 minggu' : 'Setiap bulan'}</option>)}
        </Select>
        <p className="text-xs text-slate-600">{autoBackup.lastRunAt ? `Cadangan otomatis terakhir: ${new Date(autoBackup.lastRunAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}.` : 'Belum pernah dibuat.'} {isAutoBackupDue(autoBackup) ? 'Jadwal sudah lewat; cadangan dibuat saat aplikasi dibuka.' : ''}</p>
        {autoBackup.lastError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-700">Cadangan otomatis terakhir gagal: {autoBackup.lastError}. Akan dicoba lagi saat aplikasi dibuka.</p>}
        <Button variant="secondary" size="sm" disabled={autoBusy} onClick={runAutoNow}><FiRefreshCw aria-hidden /> {autoBusy ? 'Memproses…' : 'Buat sekarang jika jadwal sudah lewat'}</Button>
      </>}
      <p className="text-xs text-slate-500">Dicek setiap kali aplikasi dibuka. Hanya 5 cadangan otomatis terbaru yang disimpan, dan cadangan manual tidak pernah dihapus. Cadangan ini tersimpan di area AccuPro pada HP ini. Untuk pindah HP, gunakan file cadangan (.apbak).</p>
    </section>}
    <section id="backup-reminder" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2"><FiClock className="text-blue-700" aria-hidden /><h2 className="font-semibold">Pengingat cadangan berkala</h2>
        <span className={`ml-auto rounded-full px-2 py-1 text-[10px] font-semibold ${reminder?.backupReminders ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{reminder?.backupReminders ? 'Aktif' : 'Mati'}</span>
      </div>
      <p className="text-sm text-slate-600">Pengingat ini hanya mengingatkan lewat notifikasi. Cadangan otomatis diatur di bagian di atas.</p>
      {reminder === null ? <Skeleton className="h-12 w-full rounded-xl" /> : <>
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 text-sm font-medium text-slate-800">
          <span className="flex items-center gap-2"><FiBell className="text-blue-700" aria-hidden /> Ingatkan saya membuat cadangan</span>
          <Switch checked={Boolean(reminder.backupReminders)} disabled={savingReminder || reminder.enabled === false} label="Ingatkan saya membuat cadangan" onChange={e => saveReminder({ backupReminders: e.target.checked })} />
        </label>
        {reminder.enabled === false && <p className="text-xs text-amber-700">Notifikasi AccuPro sedang mati. Aktifkan di menu Notifikasi agar pengingat bisa muncul.</p>}
        {reminder.backupReminders && <Select id="backup-reminder-interval" label="Ingatkan membuat cadangan setiap" value={String(reminder.backupIntervalDays)} disabled={savingReminder} onChange={e => saveReminder({ backupIntervalDays: Number(e.target.value) })}>
          {[7, 14, 30, 60, 90, 180].map(days => <option key={days} value={days}>{days} hari</option>)}
        </Select>}
        {notifPermission === 'denied' && <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-700">Izin notifikasi ditolak. Pengingat tidak akan muncul sampai izin diaktifkan di Pengaturan Android.</p>}
        <p className="text-xs text-slate-500">{reminder.lastBackupAt ? `Cadangan terakhir: ${new Date(reminder.lastBackupAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}.` : 'Belum ada cadangan yang tercatat dari pengingat ini.'} Atur notifikasi lain di menu Notifikasi.</p>
      </>}
    </section>
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2"><FiDownload className="text-blue-700" aria-hidden /><h2 className="font-semibold">Pulihkan cadangan data tambahan</h2><FormHelp id="storage-restore" /></div>
      <p className="text-sm text-slate-600">Pilih file cadangan dari penyimpanan HP. Data tambahan saat ini akan diganti setelah kamu mengonfirmasi. Cadangan lama versi 0.8–0.9 juga bisa dibuka.</p>
      {onAndroid ? <Button variant="secondary" disabled={busy} onClick={pickAndroidJson}>Pilih file dari Berkas HP</Button> : <FilePicker label={busy ? 'Memeriksa…' : 'Pilih file cadangan'} accept=".json,.apjson,application/json" disabled={busy} onChange={selectFile} />}
    </section>
    {pendingEncrypted && <section className="space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm"><label className="block font-semibold">Masukkan kode pemulihan untuk membuka file cadangan<input type="text" autoComplete="off" autoCapitalize="off" spellCheck={false} value={importCode} onChange={e => setImportCode(e.target.value)} className="mt-1 w-full rounded-lg border border-blue-200 p-3 font-mono" /></label><button type="button" disabled={busy || !importCode} onClick={importEncrypted} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-50">Buka cadangan</button><button type="button" onClick={() => { setPendingEncrypted(null); setImportCode('') }} className="ml-3 font-semibold text-blue-700">Batal</button></section>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {pending && <ConfirmDialog title="Pulihkan cadangan data tambahan?" description="Pengaturan dan catatan tambahan saat ini akan diganti. Jurnal pembukuan utama tidak berubah. Pastikan file cadangan berasal dari sumber yang kamu percaya." confirmLabel="Pulihkan data" danger onClose={() => { setPending(null); setJsonPin('') }} onConfirm={confirmRestore}>{pinRequired && <label className="mt-3 block text-sm font-semibold text-blue-900">PIN AccuPro<input type="password" inputMode="numeric" autoComplete="off" value={jsonPin} onChange={e => setJsonPin(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 p-3" /></label>}</ConfirmDialog>}
    {dbPending && <ConfirmDialog title="Pulihkan pembukuan dari cadangan?" description={`Akun, jurnal, dan transaksi saat ini akan diganti dengan isi cadangan ${dbPending}. AccuPro membuat salinan pengaman terlebih dahulu. Lanjutkan?`} confirmLabel="Pulihkan pembukuan" danger onClose={() => { setDbPending(null); setRestorePin('') }} onConfirm={dbRestore}>{pinRequired && <label className="mt-3 block text-sm font-semibold text-blue-900">PIN AccuPro<input type="password" inputMode="numeric" autoComplete="off" value={restorePin} onChange={e => setRestorePin(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 p-3" /></label>}</ConfirmDialog>}
  </div>
}
