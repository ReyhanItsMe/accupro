/** Kartu saldo kas: nominal (animasi count-up), indikator arus kas naik/turun, ikon dompet mengambang. */
import { useEffect } from 'react'
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { FiTrendingUp, FiTrendingDown } from 'react-icons/fi'
import { MdAccountBalanceWallet as WalletIcon } from 'react-icons/md'
import { formatRupiah } from '../../utils/formatters.js'

/** Angka Rupiah yang beranimasi dari nilai sebelumnya ke nilai baru (spring). */
function AnimatedRupiah({ value }) {
  const target = useMotionValue(0)
  const spring = useSpring(target, { stiffness: 60, damping: 18 })
  const text = useTransform(spring, (v) => formatRupiah(Math.round(v)))

  useEffect(() => {
    target.set(value)
  }, [target, value])

  return <motion.span>{text}</motion.span>
}

export default function SaldoKasCard({ kas, bank, netFlow, periodLabel }) {
  const total = kas + bank
  const positive = netFlow >= 0
  const TrendIcon = positive ? FiTrendingUp : FiTrendingDown

  return (
    <section
      aria-label="Saldo kas"
      className="rounded-2xl bg-white p-5 shadow-xl shadow-slate-900/10 ring-1 ring-slate-200/60"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Saldo Kas</p>
          <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
            <AnimatedRupiah value={total} />
          </p>

          {/* Indikator arus kas: naik (hijau) / turun (merah) */}
          <p
            className={`mt-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
              positive ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
            }`}
          >
            <TrendIcon className="h-4 w-4" aria-hidden />
            <span className="tabular-nums">
              {positive ? '+' : '−'}
              {formatRupiah(Math.abs(netFlow))}
            </span>
            <span className="font-medium opacity-80">arus kas {periodLabel}</span>
          </p>
        </div>

        {/* Ikon dompet - mengambang halus (micro-animation) */}
        <motion.div
          aria-hidden
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }}
          className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-blue-500 to-indigo-600 text-white shadow-lg shadow-blue-600/30"
        >
          <WalletIcon className="h-8 w-8" />
        </motion.div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-sm">
        <div>
          <dt className="text-xs text-slate-500">Kas</dt>
          <dd className="font-semibold text-slate-900 tabular-nums">{formatRupiah(kas)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Bank</dt>
          <dd className="font-semibold text-slate-900 tabular-nums">{formatRupiah(bank)}</dd>
        </div>
      </dl>
    </section>
  )
}
