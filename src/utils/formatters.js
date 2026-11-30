import { getSettings } from '../services/settingsService.js'

/**
 * Helper format Rupiah & tanggal Indonesia.
 * Semua fungsi murni (tanpa efek samping) dan aman untuk input kosong/invalid.
 */

const currencyFormatters = new Map()
function rupiahFormatterFor(locale, decimals) {
  const key = `${locale}-${decimals}`
  if (!currencyFormatters.has(key)) currencyFormatters.set(key, new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals, maximumFractionDigits: decimals,
  }))
  return currencyFormatters.get(key)
}

const numberFormatter = new Intl.NumberFormat('id-ID')

const compactFormatter = new Intl.NumberFormat('id-ID', {
  notation: 'compact',
  maximumFractionDigits: 1,
})

const longDateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

const shortDateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

/** 1500000 → "Rp 1.500.000" */
export function formatRupiah(value) {
  const n = Number(value)
  const { symbol, decimals, separators } = getSettings().format
  const digits = decimals === '2' ? 2 : 0
  const formatted = rupiahFormatterFor(separators === 'en-US' ? 'en-US' : 'id-ID', digits).format(Number.isFinite(n) ? n : 0)
  return symbol === 'none' ? formatted : symbol === 'IDR' ? `IDR ${formatted}` : `Rp ${formatted}`
}

/** 1500000 → "1.500.000" (tanpa simbol) */
export function formatNumber(value) {
  const n = Number(value)
  return numberFormatter.format(Number.isFinite(n) ? n : 0)
}

/** 1500000 → "1,5 jt" · 500000 → "500 rb" — untuk sumbu chart & label ringkas. */
export function compactRupiah(value) {
  const n = Number(value)
  return compactFormatter.format(Number.isFinite(n) ? n : 0)
}

/** "2026-11-30" | Date → "30 November 2026" */
export function formatDate(value) {
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? '-' : longDateFormatter.format(d)
}

/** "2026-11-30" | Date → "30 Nov 2026" */
export function formatShortDate(value) {
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? '-' : shortDateFormatter.format(d)
}
