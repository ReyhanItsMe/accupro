import SettingsHeader from '../../components/molecules/SettingsHeader.jsx'
import { useLicense } from '../../hooks/useLicense.js'
export default function SecurityPage() {
 const { status } = useLicense()
 return <div className="space-y-4"><SettingsHeader title="Perangkat & lisensi" subtitle="Akses bulanan diverifikasi secara offline." /><section className="rounded-2xl border bg-white p-5 text-sm"><p>Device ID: <strong>{status?.device_id || '—'}</strong></p><p>Status: <strong>{status?.status || '—'}</strong></p><p>Lisensi: {status?.license_id || '—'}</p><p>Data SQLite tidak dihapus saat lisensi kedaluwarsa. Cadangkan data secara berkala.</p></section></div>
}
