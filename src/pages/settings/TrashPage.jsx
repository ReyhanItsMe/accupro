import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { FiClock, FiRotateCcw, FiTrash2, FiAlertTriangle } from 'react-icons/fi'
import Button from '../../components/atoms/Button.jsx'
import ConfirmDialog from '../../components/atoms/ConfirmDialog.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import { showToast } from '../../hooks/useToast.js'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { syncLocalNotifications } from '../../services/localNotifications.js'

const RETENTION_OPTIONS = [3, 7, 15, 30]
const formatTimestamp = seconds => new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium', timeStyle: 'short',
}).format(new Date(seconds * 1000))
const retentionText = seconds => {
  const days = Math.ceil((seconds - Date.now() / 1000) / 86400)
  return days <= 0 ? 'Akan dihapus saat aplikasi aktif' : days === 1 ? 'Dihapus otomatis dalam 1 hari' : `Dihapus otomatis dalam ${days} hari`
}

export default function TrashPage() {
  const ready = isRealBackend()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(ready)
  const [savingRetention, setSavingRetention] = useState(false)
  const [workingId, setWorkingId] = useState('')
  const [confirm, setConfirm] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!ready) return
    setLoading(true)
    setError('')
    try {
      setData(await callBackend('get_trash'))
    } catch (loadError) {
      setError(loadError?.message || 'Sampah belum dapat dimuat.')
    } finally {
      setLoading(false)
    }
  }, [ready])

  useEffect(() => { void Promise.resolve().then(load) }, [load])

  async function changeRetention(event) {
    const days = Number(event.target.value)
    setSavingRetention(true)
    setError('')
    try {
      const result = await callBackend('set_trash_retention', { retention_days: days })
      setData(current => current ? { ...current, retention_days: result.retention_days } : current)
      showToast(`Masa simpan untuk catatan baru diatur ${days} hari.`)
    } catch (saveError) {
      setError(saveError?.message || 'Masa simpan belum berhasil diubah.')
    } finally {
      setSavingRetention(false)
    }
  }

  async function restore(item) {
    setWorkingId(item.id)
    setError('')
    try {
      await callBackend('restore_trash', { id: item.id })
      showToast(`“${item.label}” dipulihkan ke pembukuan.`)
      setData(current => current ? { ...current, items: current.items.filter(row => row.id !== item.id) } : current)
      void syncLocalNotifications({ appLocked: false }).catch(() => {})
    } catch (restoreError) {
      const message = restoreError?.message || 'Catatan belum dapat dipulihkan.'
      await load()
      setError(message)
    } finally {
      setWorkingId('')
    }
  }

  async function permanentlyDelete(item) {
    setWorkingId(item.id)
    setError('')
    try {
      await callBackend('delete_trash_item', { id: item.id })
      setData(current => current ? { ...current, items: current.items.filter(row => row.id !== item.id) } : current)
      showToast('Catatan dihapus permanen.')
      setConfirm(null)
      void syncLocalNotifications({ appLocked: false }).catch(() => {})
    } catch (deleteError) {
      setError(deleteError?.message || 'Penghapusan permanen gagal.')
    } finally {
      setWorkingId('')
    }
  }

  async function emptyTrash() {
    setWorkingId('all')
    setError('')
    try {
      const result = await callBackend('empty_trash')
      setData(current => current ? { ...current, items: [] } : current)
      setConfirm(null)
      showToast(`${result.deleted_count} catatan dihapus permanen.`)
      void syncLocalNotifications({ appLocked: false }).catch(() => {})
    } catch (emptyError) {
      setError(emptyError?.message || 'Sampah belum berhasil dikosongkan.')
    } finally {
      setWorkingId('')
    }
  }

  const items = data?.items ?? []

  return <div className="space-y-5">
    <PageHeader art eyebrow="Data & keamanan" title="Sampah" subtitle="Pulihkan catatan atau hapus permanen. Catatan di sini tidak masuk ke daftar aktif dan laporan." />

    {!ready ? <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Sampah pembukuan tersimpan aman di database perangkat. Buka aplikasi AccuPro di Android untuk mengelola catatan yang dihapus.</p> : <>
      <section className="flex flex-col gap-3 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700"><FiClock aria-hidden /></span>
          <div>
            <h2 className="text-sm font-bold text-slate-900">Penghapusan otomatis</h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-600">Catatan yang melewati masa simpan akan dihapus permanen saat AccuPro aktif kembali. Pilihan di bawah berlaku untuk catatan yang baru dipindahkan; tanggal hapus yang sudah tercatat tidak berubah.</p>
          </div>
        </div>
        <label className="shrink-0 text-sm font-semibold text-slate-700">
          Masa simpan
          <select value={data?.retention_days ?? 30} onChange={changeRetention} disabled={savingRetention || loading} className="mt-1 block min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none sm:w-40">
            {RETENTION_OPTIONS.map(days => <option key={days} value={days}>{days} hari</option>)}
          </select>
        </label>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Catatan di Sampah</h2>
            <p className="text-xs text-slate-500">{items.length} catatan · masa simpan aktif {data?.retention_days ?? 30} hari</p>
          </div>
          <Button variant="danger" disabled={loading || items.length === 0 || Boolean(workingId)} onClick={() => setConfirm({ type: 'empty' })}>
            <FiTrash2 aria-hidden /> Kosongkan Sampah
          </Button>
        </div>

        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {loading && <div aria-busy="true" className="space-y-2"><Skeleton className="h-24 rounded-2xl" /><Skeleton className="h-24 rounded-2xl" /></div>}
        {!loading && items.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-500"><FiTrash2 aria-hidden /></span>
          <h3 className="mt-3 font-semibold text-slate-800">Sampah kosong</h3>
          <p className="mt-1 text-sm text-slate-500">Catatan yang kamu pindahkan ke Sampah akan muncul di sini.</p>
        </div>}

        <AnimatePresence initial={false}>
          {!loading && items.map(item => <motion.article key={item.id} layout initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.16, ease: 'easeOut' }} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="break-words text-sm font-bold text-slate-900">{item.label}</h3>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">{item.record_type.replaceAll('_', ' ')}</span>
                </div>
                {item.description && <p className="mt-1 break-words text-xs leading-relaxed text-slate-600">{item.description}</p>}
                <p className="mt-2 text-[11px] text-slate-500">Dipindahkan {formatTimestamp(item.trashed_at)} · {retentionText(item.purge_at)}</p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Button variant="secondary" size="sm" disabled={Boolean(workingId)} onClick={() => restore(item)}>
                  <FiRotateCcw aria-hidden /> Pulihkan
                </Button>
                <Button variant="ghost" size="sm" disabled={Boolean(workingId)} onClick={() => setConfirm({ type: 'delete', item })} className="text-red-700 hover:bg-red-50 hover:text-red-800">
                  <FiTrash2 aria-hidden /> Hapus permanen
                </Button>
              </div>
            </div>
          </motion.article>)}
        </AnimatePresence>
      </section>

      <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-900"><FiAlertTriangle className="mt-0.5 shrink-0" aria-hidden /> Pemindahan ke Sampah menyembunyikan jurnal dan catatan subbuku terkait dari pembukuan aktif. Catatan periode yang telah ditutup atau transaksi bank yang sudah direkonsiliasi tidak dapat dipindahkan. Pemulihan dapat ditolak jika periode terkait sudah ditutup setelah catatan dipindahkan.</p>
    </>}

    {confirm?.type === 'empty' && <ConfirmDialog title="Kosongkan Sampah?" description={`Semua ${items.length} catatan di Sampah dan jurnal/subbuku yang terkait akan dihapus permanen. Tindakan ini tidak dapat dibatalkan. PIN, lisensi, pengaturan, dan catatan aktif tidak ikut dihapus.`} confirmLabel="Hapus permanen" danger busy={workingId === 'all'} onClose={() => setConfirm(null)} onConfirm={emptyTrash}>
      {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    </ConfirmDialog>}
    {confirm?.type === 'delete' && <ConfirmDialog title="Hapus catatan permanen?" description={`“${confirm.item.label}” beserta catatan subbuku dan jurnal yang terhubung akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.`} confirmLabel="Hapus permanen" danger busy={workingId === confirm.item.id} onClose={() => setConfirm(null)} onConfirm={() => permanentlyDelete(confirm.item)}>
      {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    </ConfirmDialog>}
  </div>
}
