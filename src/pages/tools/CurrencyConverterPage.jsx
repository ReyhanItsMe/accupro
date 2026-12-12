/** Konversi USD↔IDR: kurs publik online (pembaruan berkala), cache terakhir, atau input manual offline. */
import Workspace from '../../components/layout/Workspace.jsx'
import { useState } from 'react'
import { FiRefreshCw, FiWifiOff, FiInfo } from 'react-icons/fi'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import { useAsyncData } from '../../hooks/useAsyncData.js'
import { useNetworkStatus } from '../../hooks/useNetworkStatus.js'
import { fetchUsdIdrRate, readCachedRate } from '../../services/rateService.js'
import { formatRupiah } from '../../utils/formatters.js'

const usdFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
export default function CurrencyConverterPage() {
  const { isOnline } = useNetworkStatus()
  const { data, isLoading, error, refresh } = useAsyncData(() => navigator.onLine ? fetchUsdIdrRate() : null)
  const [mode, setMode] = useState('auto')
  const [manual, setManual] = useState('')
  const [amount, setAmount] = useState('1')
  const [direction, setDirection] = useState('usd-idr')
  const cached = readCachedRate()
  const rate = mode === 'manual' ? Number(manual) : mode === 'cache' ? cached?.rate : (data?.rate ?? cached?.rate)
  const validRate = Number.isFinite(rate) && rate > 0
  const base = Math.max(0, Number(amount) || 0)
  const converted = validRate ? direction === 'usd-idr' ? base * rate : base / rate : null
  const source = mode === 'manual' ? 'Input manual (belum diverifikasi)' : mode === 'cache' || !data ? 'Cache kurs terakhir' : 'Kurs online terkini'
  const snapshot = mode === 'cache' || !data ? cached : data
  return <div className="space-y-4">
    <PageHeader dataTour="currency-page" art eyebrow="Tools · kurs" title="Konversi USD ↔ IDR" subtitle="Hitung dolar dan Rupiah tanpa mencatat jurnal." />
    {!isOnline && <p className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800"><FiWifiOff aria-hidden /> Offline: gunakan kurs terakhir atau isi kurs manual.</p>}
    <Workspace aside={<>
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <Select id="rate-mode" label="Sumber kurs 1 USD" value={mode} onChange={e => setMode(e.target.value)}>
        <option value="auto">Online, lalu fallback ke cache</option><option value="cache">Cache terakhir di perangkat</option><option value="manual">Isi kurs manual</option>
      </Select>
      {mode === 'manual' ? <Input id="manual-rate" label="1 USD = berapa Rupiah?" type="number" min="0" value={manual} onChange={e => setManual(e.target.value)} placeholder="Contoh: 16000" /> :
        <div className="rounded-xl bg-blue-50 p-3"><p className="text-xs text-slate-500">{source}</p>{isLoading && mode === 'auto' && !cached ? <Skeleton className="mt-2 h-7 w-36" /> : <p className="mt-1 text-lg font-bold tabular-nums text-blue-900">{validRate ? formatRupiah(rate) : 'Belum ada kurs tersimpan'}</p>}
          {snapshot?.updatedAt && <p className="mt-1 text-xs text-slate-500">Terakhir diperbarui penyedia: {snapshot.updatedAt}</p>}
        </div>}
      {error && <p role="status" className="text-sm text-amber-700">Kurs online gagal: {error.message}. {cached ? 'Menggunakan cache terakhir.' : 'Isi manual untuk melanjutkan.'}</p>}
      <button type="button" disabled={!isOnline || isLoading} onClick={refresh} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-blue-700 transition-colors hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"><FiRefreshCw className={isLoading ? 'animate-spin' : ''} aria-hidden /> Perbarui kurs online</button>
    </section>
    <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-500"><FiInfo className="mt-0.5 shrink-0" aria-hidden /> Kurs online berasal dari open.er-api.com, biasanya diperbarui berkala (bukan kurs transaksi real-time per detik). Periksa tanggal penyedia dan kurs bank sebelum transaksi. Cache tersimpan pada perangkat ini; input manual tidak mengubah jurnal.</p>
    </>}>
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <Select id="conversion-direction" label="Arah konversi" value={direction} onChange={e => setDirection(e.target.value)}><option value="usd-idr">USD → IDR</option><option value="idr-usd">IDR → USD</option></Select>
      <Input id="conversion-amount" label={direction === 'usd-idr' ? 'Jumlah USD' : 'Jumlah Rupiah'} type="number" min="0" value={amount} onChange={e => setAmount(e.target.value)} />
      <div className="rounded-xl bg-slate-900 p-4 text-white"><p className="text-xs text-slate-300">Hasil perkiraan · {source}</p><p className="mt-1 break-words text-2xl font-bold tabular-nums">{converted === null ? 'Isi kurs dahulu' : direction === 'usd-idr' ? formatRupiah(converted) : usdFormat.format(converted)}</p></div>
    </section>
    </Workspace>
  </div>
}
