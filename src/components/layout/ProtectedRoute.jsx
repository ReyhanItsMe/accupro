import { Outlet } from 'react-router'
import { useEffect, useState } from 'react'
import { callBackend } from '../../services/capacitorBridge.js'
import LegacyMigrationGate from '../../pages/license/LegacyMigrationGate.jsx'
import { useLicense } from '../../hooks/useLicense.js'
import { useSecurity } from '../../hooks/useSecurity.js'
import PaidGate from '../../pages/license/PaidGate.jsx'
import SecurityGate from '../../pages/license/SecurityGate.jsx'

function SecurityRoute() {
  const { ready, status, error, recoveryCode, refresh } = useSecurity()
  const [migration, setMigration] = useState(null)
  useEffect(() => {
    let mounted = true
    callBackend('get_migration_status').then(result => { if (mounted) setMigration(result) })
      .catch(err => { if (mounted) setMigration({ error: err.message }) })
    return () => { mounted = false }
  }, [])
  if (!migration) return <div role="status" className="grid min-h-dvh place-items-center bg-[#f8faff]">Memeriksa migrasi data lokal…</div>
  if (migration.error) return <div role="alert" className="grid min-h-dvh place-items-center bg-[#f8faff] px-4 text-red-700">Gagal memeriksa data lama: {migration.error}</div>
  if (migration.required) return <LegacyMigrationGate onComplete={() => { setMigration({ required: false }); void refresh().catch(() => {}) }} />
  if (!ready) return <div role="status" className="grid min-h-dvh place-items-center bg-[#f8faff] text-sm font-medium text-blue-700">Memeriksa keamanan lokal…</div>
  // A failed backend query must fail closed; it must not masquerade as an unconfigured PIN.
  if (!status) return <div role="alert" className="grid min-h-dvh place-items-center bg-[#f8faff] px-4 text-center text-sm text-red-700"><div className="rounded-2xl bg-white p-6 shadow-sm"><p>Gagal memeriksa pengaturan keamanan: {error || 'Backend tidak tersedia.'}</p><button type="button" onClick={() => void refresh().catch(() => {})} className="mt-4 rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white">Coba lagi</button></div></div>
  return (!status.configured || status.unlocked) && !recoveryCode ? <Outlet /> : <SecurityGate />
}
export default function ProtectedRoute() {
  const { ready, active } = useLicense()
  if (!ready) return <div role="status" className="grid min-h-dvh place-items-center bg-[#f8faff] px-4 pt-[var(--app-safe-top)] pb-[var(--app-safe-bottom)] text-sm font-medium text-blue-700"><span className="rounded-2xl border border-blue-100 bg-white px-5 py-4 shadow-sm">Memeriksa lisensi offline…</span></div>
  return active ? <SecurityRoute /> : <PaidGate />
}
