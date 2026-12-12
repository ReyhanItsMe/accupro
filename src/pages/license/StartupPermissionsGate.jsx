/**
 * Layar izin satu kali di awal (Android). Ditampilkan setelah gerbang keamanan dan sebelum aplikasi utama.
 * Di web dan desktop, komponen ini hanya meneruskan children.
 */
import { useEffect, useState } from 'react'
import Button from '../../components/atoms/Button.jsx'
import {
  isStartupPermissionPlatform,
  isStartupPermissionsDone,
  markStartupPermissionsDone,
  readStartupPermissions,
  requestStartupPermissions,
} from '../../services/startupPermissions.js'

const ROWS = [
  {
    key: 'notifications',
    title: 'Notifikasi',
    detail: 'Pengingat jatuh tempo piutang dan utang, stok menipis, dan pengingat cadangan data.',
  },
  {
    key: 'exactAlarm',
    title: 'Alarm tepat waktu',
    detail: 'Agar pengingat terkirim tepat pada jam yang dipilih. Android membuka layar pengaturan alarm.',
  },
  {
    key: 'storage',
    title: 'Penyimpanan berkas',
    detail: 'Untuk cadangan dan berkas laporan di Android 12 ke bawah. Foto diambil lewat pemilih foto sistem; kamera dibuka saat memindai struk.',
  },
]

const STATE_LABEL = {
  granted: 'Diizinkan',
  denied: 'Ditolak · bisa diubah di pengaturan Android',
  prompt: 'Belum diminta',
  unavailable: 'Tidak diperlukan di perangkat ini',
}

export default function StartupPermissionsGate({ children }) {
  const [active, setActive] = useState(() => isStartupPermissionPlatform() && !isStartupPermissionsDone())
  const [current, setCurrent] = useState(null)
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!active) return undefined
    let mounted = true
    readStartupPermissions()
      .then(state => { if (mounted) setCurrent(state) })
      .catch(() => { if (mounted) setCurrent({}) })
    return () => { mounted = false }
  }, [active])

  if (!active) return children

  const shown = result ?? current ?? {}

  const allow = async () => {
    setBusy(true)
    try {
      setResult(await requestStartupPermissions())
    } finally {
      setBusy(false)
    }
  }

  const later = () => {
    markStartupPermissionsDone({ skipped: true })
    setActive(false)
  }

  return <main className="grid min-h-dvh place-items-center bg-[#f8faff] px-4 py-8">
    <section aria-labelledby="startup-permissions-title" className="w-full max-w-md space-y-5 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200/70 sm:p-8">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Sebelum mulai</p>
        <h1 id="startup-permissions-title" className="text-xl font-bold text-slate-900">Izinkan akses yang dibutuhkan</h1>
        <p className="text-sm text-slate-600">Ini diminta sekali. Tanpa notifikasi, pengingat jatuh tempo dan stok tidak akan muncul.</p>
      </header>

      <ul className="divide-y divide-slate-100 rounded-2xl bg-slate-50">
        {ROWS.map(row => <li key={row.key} className="min-w-0 space-y-1 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="text-sm font-semibold text-slate-900">{row.title}</p>
            <p className={`text-xs font-medium ${shown[row.key] === 'granted' ? 'text-emerald-700' : shown[row.key] === 'denied' ? 'text-amber-700' : 'text-slate-500'}`}>
              {shown[row.key] ? STATE_LABEL[shown[row.key]] ?? shown[row.key] : 'Memeriksa…'}
            </p>
          </div>
          <p className="text-xs leading-relaxed text-slate-600">{row.detail}</p>
        </li>)}
      </ul>

      {result ? <div role="status" className="space-y-3">
        <p className="text-sm text-slate-700">Pengaturan tersimpan. Anda bisa mengubahnya kapan saja di Pengaturan Android.</p>
        <Button className="w-full" onClick={() => setActive(false)}>Lanjutkan</Button>
      </div> : <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={later} disabled={busy}>Nanti saja</Button>
        <Button onClick={allow} disabled={busy}>{busy ? 'Meminta izin…' : 'Izinkan dan lanjut'}</Button>
      </div>}
    </section>
  </main>
}
