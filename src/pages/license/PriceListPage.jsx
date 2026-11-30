import { Link } from 'react-router'
import { FiArrowLeft, FiArrowRight, FiCheck, FiClock, FiMessageCircle, FiShield } from 'react-icons/fi'
import logoHorizontal from '../../assets/logo/accupro-logo-horizontal.png'
import wallpaper from '../../assets/backgrounds/finance-wallpaper.webp'
import { pricePlans, formatPrice } from '../../config/pricing.js'
import { useLicense } from '../../hooks/useLicense.js'
import { isTauri } from '../../services/tauriBridge.js'

const admin = (import.meta.env.VITE_ADMIN_WHATSAPP || '').replace(/[^0-9]/g, '')

export default function PriceListPage() {
  // Katalog tidak tergantung status lisensi; Device ID hanya dilampirkan bila tersedia.
  const { status } = useLicense()
  function orderUrl(plan) {
    const id = status?.device_id ? ` Device ID saya: ${status.device_id}.` : ' Mohon panduan untuk mengirim Device ID saya.'
    const message = `Halo admin AccuPro, saya ingin paket ${plan.label} (${formatPrice(plan.price)}).${id}`
    return `https://wa.me/${admin}?text=${encodeURIComponent(message)}`
  }
  async function contact(event, url) {
    if (!isTauri()) return
    event.preventDefault()
    try { const { openUrl } = await import('@tauri-apps/plugin-opener'); await openUrl(url) }
    catch { window.open(url, '_blank', 'noopener,noreferrer') }
  }

  return <div className="relative min-h-dvh overflow-hidden bg-[#f8faff] text-slate-900">
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-20 h-96 bg-[radial-gradient(ellipse_at_15%_10%,rgba(191,219,254,.4),transparent_60%),radial-gradient(ellipse_at_90%_65%,rgba(224,231,255,.5),transparent_55%)]" />
    <header className="relative z-10 border-b border-slate-200/70 bg-white/90 pt-[var(--app-safe-top)] backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-3xl items-center justify-between gap-3 px-4">
        <Link to="/" aria-label="Kembali ke AccuPro"><img src={logoHorizontal} alt="AccuPro" width={640} height={141} draggable={false} className="h-9 w-auto select-none" /></Link>
        <Link to="/" className="inline-flex items-center gap-1.5 rounded-full border border-blue-100 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"><FiArrowLeft aria-hidden /> Kembali</Link>
      </div>
    </header>

    <main className="relative mx-auto w-full max-w-3xl space-y-5 px-4 pt-5 pb-[calc(3rem+var(--app-safe-bottom))]">
      <section className="relative isolate overflow-hidden rounded-[1.6rem] border border-blue-100/80 p-5 shadow-sm shadow-blue-900/5 sm:p-7">
        <img src={wallpaper} alt="" aria-hidden="true" draggable={false} className="absolute inset-0 -z-20 h-full w-full object-cover object-[center_35%]" />
        <div className="absolute inset-0 -z-10 bg-linear-to-r from-white/95 via-white/85 to-white/35" />
        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-white/80 px-3 py-1 text-[10px] font-bold tracking-[.12em] text-blue-700 uppercase"><span className="h-1.5 w-1.5 rounded-full bg-blue-500" /> Harga langganan</span>
        <h1 className="mt-5 max-w-md text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Pilih paket yang pas untuk Anda.</h1>
        <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-600">Pembukuan lokal AccuPro, satu perangkat per lisensi. Harga jelas, aktivasi manual, tanpa tagihan otomatis.</p>
      </section>

      <div className="flex items-center justify-between gap-3 px-1"><h2 className="text-base font-bold text-slate-900">Daftar paket</h2><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">5 pilihan</span></div>
      <div className="grid gap-3 sm:grid-cols-2">
        {pricePlans.map(plan => {
          const savings = plan.months * pricePlans[0].price - plan.price
          const featured = plan.id === '1-year'
          return <article key={plan.id} className={`flex flex-col rounded-2xl border p-5 shadow-sm shadow-blue-900/5 ${featured ? 'border-blue-600 bg-linear-to-br from-blue-700 to-indigo-700 text-white sm:col-span-2' : 'border-slate-200 bg-white text-slate-900'}`}>
            <div className="flex items-center justify-between gap-2"><span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${featured ? 'text-blue-100' : 'text-blue-700'}`}><FiClock aria-hidden /> Masa aktif {plan.days} hari</span>{featured && <span className="rounded-full bg-white/20 px-2.5 py-1 text-[10px] font-bold text-white">Paling hemat</span>}</div>
            <h3 className="mt-3 text-lg font-bold">{plan.label}</h3>
            <p className="mt-1 text-3xl font-bold tracking-tight">{formatPrice(plan.price)}</p>
            <p className={`mt-2 text-xs ${featured ? 'text-blue-100' : 'text-slate-500'}`}>{savings ? `Hemat ${formatPrice(savings)} dibanding paket bulanan` : 'Paket awal yang fleksibel'}</p>
            <div className="mt-auto pt-5">{admin ? <a href={orderUrl(plan)} onClick={event => contact(event, orderUrl(plan))} target="_blank" rel="noreferrer" className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition active:scale-[.99] ${featured ? 'bg-white text-blue-700 hover:bg-blue-50' : 'bg-blue-50 text-blue-700 hover:bg-blue-100'}`}><FiMessageCircle aria-hidden /> Pesan paket ini <FiArrowRight aria-hidden /></a> : <p className={`rounded-xl px-3 py-2 text-xs ${featured ? 'bg-white/10 text-blue-100' : 'bg-amber-50 text-amber-800'}`}>Nomor admin belum diatur. Isi VITE_ADMIN_WHATSAPP saat build.</p>}</div>
          </article>
        })}
      </div>

      <section className="space-y-3 rounded-2xl border border-blue-100 bg-white p-5 text-sm text-slate-600 shadow-sm shadow-blue-900/5">
        <h2 className="flex items-center gap-2 font-bold text-slate-900"><FiShield className="text-blue-600" aria-hidden /> Cara berlangganan</h2>
        <p className="flex items-start gap-2"><FiCheck className="mt-0.5 shrink-0 text-blue-600" aria-hidden /> Pilih paket, kirim Device ID ke admin, lalu tempel token di halaman aktivasi.</p>
        <p className="flex items-start gap-2"><FiCheck className="mt-0.5 shrink-0 text-blue-600" aria-hidden /> 1 bulan dihitung 30 hari; 1 tahun 365 hari. Perpanjangan bisa dilakukan sebelum masa aktif berakhir.</p>
        <p className="flex items-start gap-2"><FiCheck className="mt-0.5 shrink-0 text-blue-600" aria-hidden /> Lisensi kedaluwarsa tidak menghapus catatan keuangan Anda.</p>
      </section>
      <Link to="/" className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-4 text-sm font-semibold text-blue-700 hover:bg-blue-50">Kembali ke aktivasi <FiArrowRight aria-hidden /></Link>
    </main>
  </div>
}
