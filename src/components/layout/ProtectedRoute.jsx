import { Outlet } from 'react-router'
import { useLicense } from '../../hooks/useLicense.js'
import PaidGate from '../../pages/license/PaidGate.jsx'
export default function ProtectedRoute() {
  const { ready, active } = useLicense()
  if (!ready) return <div role="status" className="grid min-h-dvh place-items-center bg-[#101b20] text-sm text-white">Memeriksa lisensi offline…</div>
  return active ? <Outlet /> : <PaidGate />
}
