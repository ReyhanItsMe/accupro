import { useState } from 'react'
import { callBackend } from '../../services/capacitorBridge.js'

// Old SQLCipher remains untouched. Do not expose accounts until the user imports
// a recovery-code-encrypted portable export and the Go backend accepts it.
export default function LegacyMigrationGate({ onComplete }) {
  const [file, setFile] = useState(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function importBackup(event) {
    event.preventDefault()
    setError('')
    if (!file || file.size > 16_000_100 || !/^[A-Za-z0-9_-]{24}$/.test(code.trim())) {
      setError('Pilih file .apbak portabel v0.20 (maksimal 16 MB) dan masukkan kode pemulihan 24 karakter.')
      return
    }
    setBusy(true)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      let binary = ''
      for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192))
      const encrypted_data = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
      await callBackend('import_portable_database', { encrypted_data, recovery_code: code.trim() })
      // The native backend only clears its gate after authenticated decryption,
      // schema validation, transactional import and a persisted migration marker.
      const status = await callBackend('get_migration_status')
      if (status.required) throw new Error('Impor belum tersimpan. Jangan hapus APK atau backup lama.')
      setCode('')
      onComplete()
    } catch (err) { setError(err.message || 'Gagal memulihkan data. Berkas lama tidak diubah.') }
    finally { setBusy(false) }
  }
  return <main className="grid min-h-dvh place-items-center bg-[#f8faff] px-4 py-10 text-slate-900">
    <section className="w-full max-w-lg space-y-4 rounded-2xl border border-amber-200 bg-white p-6 shadow-sm">
      <h1 className="text-xl font-bold">Impor data lama diperlukan</h1>
      <p className="text-sm leading-relaxed">Database SQLCipher dari APK sebelumnya terdeteksi. Backend Go tidak dapat membukanya langsung. Akun dan jurnal baru diblokir sampai backup portabel terenkripsi v0.20 berhasil dipulihkan. File database lama tetap disimpan, tidak dihapus atau ditimpa.</p>
      <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">Jangan uninstall aplikasi atau hapus data aplikasi. Jika belum punya ekspor <code>.apbak</code> dan kode pemulihannya, jangan lanjutkan. Hubungi pengelola untuk memulihkan akses ke APK lama dan buat ekspor portabel terlebih dahulu.</p>
      <form onSubmit={importBackup} className="space-y-4">
        <label className="block text-sm font-medium">File backup portabel v0.20 (.apbak)
          <input type="file" accept=".apbak,application/octet-stream" onChange={event => setFile(event.target.files?.[0] || null)} className="mt-2 block w-full text-sm" required />
        </label>
        <label className="block text-sm font-medium">Kode pemulihan backup
          <input value={code} onChange={event => setCode(event.target.value)} autoComplete="off" spellCheck={false} maxLength={24} className="mt-2 block w-full rounded-xl border border-slate-300 p-3 font-mono" placeholder="24 karakter" required />
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-blue-600 p-3 font-semibold text-white disabled:opacity-50">{busy ? 'Memverifikasi dan memulihkan…' : 'Impor backup portabel'}</button>
      </form>
    </section>
  </main>
}
