/**
 * Satuan dan konversi untuk Pembagian Keuntungan dan Konversi Satuan.
 * Dasar berat adalah gram, dasar volume adalah mililiter. Satuan hitungan (butir, buah, dan sejenisnya)
 * hanya cocok dengan dirinya sendiri. Konversi berat ke volume memakai berat jenis (gram per mililiter).
 * Modul ini murni tanpa I/O, jadi bisa diuji langsung.
 */

export const FAMILY_LABELS = { mass: 'Berat', volume: 'Volume', count: 'Hitungan' }
const OTHER_FAMILY = { mass: 'volume', volume: 'mass' }
// Satuan yang ditampilkan di tabel harga per satuan (Pembagian Keuntungan). Halaman konversi menampilkan semuanya.
export const PRICE_GUIDE_CODES = { mass: ['g', 'ons', 'kg'], volume: ['ml', 'sdm', 'l'] }
export const DENSITY_MAX = 25

// factor = nilai satu satuan dalam dasar keluarganya (gram untuk berat, mililiter untuk volume).
export const UNITS = [
  { code: 'mg', family: 'mass', short: 'mg', name: 'miligram', factor: 0.001, aliases: ['milligram'] },
  { code: 'g', family: 'mass', short: 'g', name: 'gram', factor: 1, aliases: ['gr', 'grm'] },
  { code: 'ons', family: 'mass', short: 'ons', name: 'ons', factor: 100, aliases: [] },
  { code: 'pon', family: 'mass', short: 'pon', name: 'pon', factor: 500, aliases: [] },
  { code: 'kg', family: 'mass', short: 'kg', name: 'kilogram', factor: 1000, aliases: ['kilo', 'kgs'] },
  { code: 'kuintal', family: 'mass', short: 'kuintal', name: 'kuintal', factor: 100000, aliases: ['kwintal'] },
  { code: 'ton', family: 'mass', short: 'ton', name: 'ton', factor: 1000000, aliases: ['tonne', 'metric ton'] },
  { code: 'lb', family: 'mass', short: 'lb', name: 'pound', factor: 453.59237, aliases: ['lbs', 'pound'] },
  { code: 'oz', family: 'mass', short: 'oz', name: 'ounce', factor: 28.349523125, aliases: ['ounce'] },
  { code: 'ml', family: 'volume', short: 'ml', name: 'mililiter', factor: 1, aliases: ['milliliter', 'cc'] },
  { code: 'cl', family: 'volume', short: 'cl', name: 'sentiliter', factor: 10, aliases: ['centiliter'] },
  { code: 'dl', family: 'volume', short: 'dl', name: 'desiliter', factor: 100, aliases: ['deciliter'] },
  { code: 'l', family: 'volume', short: 'l', name: 'liter', factor: 1000, aliases: ['lt', 'ltr', 'litre'] },
  { code: 'sdt', family: 'volume', short: 'sdt', name: 'sendok teh', factor: 5, aliases: [] },
  { code: 'sdm', family: 'volume', short: 'sdm', name: 'sendok makan', factor: 15, aliases: [] },
  { code: 'floz', family: 'volume', short: 'fl oz', name: 'fl oz (US)', factor: 29.5735295625, aliases: ['fluid ounce'] },
  { code: 'galon', family: 'volume', short: 'galon', name: 'galon (US)', factor: 3785.411784, aliases: ['gallon', 'gal'] },
  { code: 'butir', family: 'count', short: 'butir', name: 'butir', factor: 1, aliases: [] },
  { code: 'buah', family: 'count', short: 'buah', name: 'buah', factor: 1, aliases: [] },
  { code: 'biji', family: 'count', short: 'biji', name: 'biji', factor: 1, aliases: [] },
  { code: 'lembar', family: 'count', short: 'lembar', name: 'lembar', factor: 1, aliases: [] },
  { code: 'batang', family: 'count', short: 'batang', name: 'batang', factor: 1, aliases: [] },
  { code: 'siung', family: 'count', short: 'siung', name: 'siung', factor: 1, aliases: [] },
  { code: 'sachet', family: 'count', short: 'sachet', name: 'sachet', factor: 1, aliases: [] },
  { code: 'bungkus', family: 'count', short: 'bungkus', name: 'bungkus', factor: 1, aliases: [] },
  { code: 'pak', family: 'count', short: 'pak', name: 'pak', factor: 1, aliases: [] },
  { code: 'pcs', family: 'count', short: 'pcs', name: 'pcs', factor: 1, aliases: ['pc', 'piece'] },
]

const BY_CODE = new Map(UNITS.map(unit => [unit.code, unit]))
const BY_TEXT = new Map()
for (const unit of UNITS) {
  for (const text of [unit.code, unit.short, unit.name, ...unit.aliases]) BY_TEXT.set(normalize(text), unit)
}

function normalize(text) {
  return String(text ?? '').trim().toLocaleLowerCase('id-ID').replace(/\s+/g, ' ')
}

/** Satuan katalog dari kode, nama, singkatan, atau alias (tanpa membedakan huruf besar). null bila tidak dikenal. */
export function findUnit(text) {
  return BY_TEXT.get(normalize(text)) ?? BY_CODE.get(normalize(text)) ?? null
}

/**
 * Satuan lengkap untuk perhitungan. Teks yang tidak dikenal (data lama yang diketik bebas) menjadi
 * keluarga 'custom': hanya cocok dengan dirinya sendiri dan tidak pernah dikonversi.
 */
export function resolveUnit(text) {
  const found = findUnit(text)
  if (found) return found
  const raw = normalize(text)
  if (!raw) return null
  return { code: raw, family: 'custom', short: raw, name: raw, factor: 1, aliases: [] }
}

/** Kode yang disimpan: kode katalog untuk satuan dikenal, teks apa adanya untuk yang lain. */
export function unitCode(text) {
  const found = findUnit(text)
  if (found) return found.code
  return String(text ?? '').trim()
}

/** Singkatan untuk ditampilkan. Kosong bila satuan belum dipilih. */
export function unitLabel(text) {
  return resolveUnit(text)?.short ?? ''
}

/** Dua teks satuan menunjuk satuan yang sama (termasuk dua teks kosong). */
export function sameUnit(a, b) {
  const x = resolveUnit(a)
  const y = resolveUnit(b)
  if (!x || !y) return normalize(a) === normalize(b)
  return x.code === y.code
}

/** Berat jenis (gram per mililiter) yang valid untuk konversi berat ke volume. */
export function hasDensity(value) {
  const n = Number(String(value ?? '').replace(',', '.'))
  return Number.isFinite(n) && n > 0
}

/** Satuan lain yang bisa dipakai bersama satuan ini. Hitungan dan satuan custom tidak punya pilihan lain. */
export function compatibleUnits(text, density) {
  const base = resolveUnit(text)
  if (!base || base.family === 'custom' || base.family === 'count') return []
  const same = UNITS.filter(unit => unit.family === base.family)
  const cross = hasDensity(density) ? UNITS.filter(unit => unit.family === OTHER_FAMILY[base.family]) : []
  return [...same, ...cross]
}

/** Apakah jumlah dari satu satuan bisa dinyatakan dalam satuan lain. */
export function canConvert(from, to, density) {
  const a = resolveUnit(from)
  const b = resolveUnit(to)
  if (!a || !b) return false
  if (a.code === b.code) return true
  if (a.family === 'custom' || b.family === 'custom' || a.family === 'count' || b.family === 'count') return false
  if (a.family === b.family) return true
  return hasDensity(density)
}

export class UnitError extends Error {}

/** Mengubah jumlah dari satu satuan ke satuan lain. Melempar UnitError bila tidak mungkin. */
export function convert(value, from, to, density) {
  const a = resolveUnit(from)
  const b = resolveUnit(to)
  if (!a || !b) throw new UnitError('Pilih satuan dulu.')
  const n = Number(value)
  if (a.code === b.code) return n
  if (!canConvert(from, to, density)) {
    const crossing = (a.family === 'mass' && b.family === 'volume') || (a.family === 'volume' && b.family === 'mass')
    if (crossing) throw new UnitError(`Mengubah ${a.short} ke ${b.short} butuh berat jenis (gram per ml).`)
    throw new UnitError(`Satuan ${a.short} tidak bisa diubah ke ${b.short}.`)
  }
  let result
  if (a.family === b.family) {
    result = (n * a.factor) / b.factor
  } else if (a.family === 'volume') {
    // ml x (gram per ml) = gram, lalu dibagi faktor satuan berat tujuan.
    result = (n * a.factor * Number(density)) / b.factor
  } else {
    // gram / (gram per ml) = ml, lalu dibagi faktor satuan volume tujuan.
    result = (n * a.factor) / Number(density) / b.factor
  }
  // Membuang noise pembulatan biner (misal 0,1 + 0,2) tanpa mengubah angka yang bermakna.
  return Number(result.toPrecision(12))
}

/**
 * Tabel harga per satuan dari satu harga. Contoh: Rp 120.000 per kg = Rp 120 per g.
 * qty adalah jumlah yang dibeli dalam satuan unitText. targetCodes opsional; default memakai PRICE_GUIDE_CODES.
 * Setiap baris menyertakan amount (berapa satuan tujuan dalam qty) dan rate (berapa satuan tujuan dalam 1 satuan asal).
 */
export function priceTable(price, qty, unitText, density, targetCodes = null) {
  const base = resolveUnit(unitText)
  if (!base || base.family === 'custom' || base.family === 'count') return []
  const codes = targetCodes ?? [
    ...PRICE_GUIDE_CODES[base.family],
    ...(hasDensity(density) ? PRICE_GUIDE_CODES[OTHER_FAMILY[base.family]] : []),
  ]
  const amountBase = Number(qty) > 0 ? Number(qty) : 1
  return codes
    .map(code => BY_CODE.get(code))
    .filter(target => target && target.code !== base.code && canConvert(base.code, target.code, density))
    .map(target => {
      const amount = convert(amountBase, base.code, target.code, density)
      return {
        code: target.code,
        short: target.short,
        amount,
        rate: convert(1, base.code, target.code, density),
        perUnit: amount > 0 ? price / amount : 0,
      }
    })
}

const qtyFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
const priceFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 })
const smallPriceFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })

const tinyFormat = new Intl.NumberFormat('id-ID', { maximumSignificantDigits: 3 })

/** 1234.5 → "1.234,5". Nilai sangat kecil memakai angka signifikan supaya tidak tampil 0. */
export function formatQty(value) {
  const n = Number(value)
  const safe = Number.isFinite(n) ? n : 0
  if (safe !== 0 && Math.abs(safe) < 0.0001) return tinyFormat.format(safe)
  return qtyFormat.format(safe)
}

/** Harga per satuan kecil tetap terbaca, misal Rp 0,12 per gram. */
export function formatUnitPrice(value) {
  const n = Number(value)
  const safe = Number.isFinite(n) ? n : 0
  const formatter = Math.abs(safe) < 1 ? smallPriceFormat : priceFormat
  return `Rp ${formatter.format(safe)}`
}
