/**
 * Perhitungan HPP dan harga jual untuk Pembagian Keuntungan.
 * Semua uang dalam rupiah bulat. Modul ini tidak melakukan I/O, jadi bisa diuji langsung.
 *
 * Satuan:
 * - Bahan punya satuan beli (misal kg atau liter) dan harga per satuan beli.
 * - Setiap baris resep boleh memakai satuan lain yang sejenis (misal gram atau sdm).
 *   Kalau kosong, dipakai satuan bahan.
 * - Berat ke volume (atau sebaliknya) butuh berat jenis bahan (gram per ml).
 */
import { canConvert, convert, hasDensity, sameUnit, unitLabel } from './units.js'

export const ROUND_STEPS = [1, 100, 500, 1000]
export const MARGIN_MODES = {
  nominal: 'Tambah keuntungan (Rp)',
  percent: 'Persen dari HPP (%)',
  fixed: 'Harga jual tetap (Rp)',
}
export const MAX_LINES = 30
export const PHOTO_MAX_CHARS = 60000

/** Angka dari input teks. Koma dan titik sama-sama diterima; nilai tidak valid menjadi 0. */
export function num(value) {
  const parsed = Number(String(value ?? '').trim().replace(',', '.'))
  return Number.isFinite(parsed) ? parsed : 0
}

/**
 * Jumlah pakai di resep, dinyatakan dalam satuan beli bahan.
 * Mengembalikan null bila satuan resep tidak bisa diubah ke satuan bahan.
 */
export function lineQuantity(line, ingredient) {
  if (!ingredient) return null
  const qty = num(line.qty)
  const target = ingredient.unit ?? ''
  const source = line.unit || target
  if (sameUnit(source, target)) return qty
  if (!canConvert(source, target, ingredient.density)) return null
  return convert(qty, source, target, ingredient.density)
}

/** Biaya satu baris resep = jumlah pakai (dalam satuan beli) x harga per satuan beli. */
export function lineCost(line, ingredient) {
  if (!ingredient) return 0
  const quantity = lineQuantity(line, ingredient)
  return quantity === null ? 0 : Math.round(quantity * num(ingredient.price))
}

/** Rincian satu baris untuk ditampilkan sebagai perhitungan. */
export function lineBreakdown(line, ingredient) {
  if (!ingredient) return null
  const quantity = lineQuantity(line, ingredient)
  const price = num(ingredient.price)
  return {
    qty: num(line.qty),
    unit: line.unit || ingredient.unit || '',
    purchaseQty: quantity,
    purchaseUnit: ingredient.unit || '',
    price,
    cost: quantity === null ? 0 : Math.round(quantity * price),
    sameUnit: sameUnit(line.unit || ingredient.unit, ingredient.unit),
  }
}

/** Total biaya satu resep (satu batch), termasuk biaya lain per batch. */
export function batchCost(product, ingredients) {
  const materials = (product.lines ?? []).reduce((sum, line) => sum + lineCost(line, ingredients[line.ingredientId]), 0)
  return materials + Math.max(0, Math.round(num(product.extraCost)))
}

/** Jumlah porsi per resep, minimal 1. */
export function portions(product) {
  return Math.max(1, Math.floor(num(product.yield)) || 1)
}

/** HPP per porsi. */
export function unitCost(product, ingredients) {
  return Math.round(batchCost(product, ingredients) / portions(product))
}

/**
 * Harga jual dari HPP dan aturan keuntungan.
 * - nominal: HPP + nilai (Rp)
 * - percent: HPP x (1 + nilai%)
 * - fixed: harga tetap, tidak dibulatkan
 * Nominal dan persen dibulatkan ke atas sesuai langkah pembulatan.
 */
export function sellingPrice(product, hpp) {
  const value = num(product.value)
  if (product.mode === 'fixed') return Math.max(0, Math.round(value))
  const raw = product.mode === 'percent' ? hpp * (1 + value / 100) : hpp + value
  const step = ROUND_STEPS.includes(Number(product.roundTo)) ? Number(product.roundTo) : 1
  return Math.max(0, Math.ceil(Math.round(raw) / step) * step)
}

/** Ringkasan lengkap satu produk untuk ditampilkan. */
export function summarize(product, ingredients) {
  const cost = batchCost(product, ingredients)
  const hpp = unitCost(product, ingredients)
  const price = sellingPrice(product, hpp)
  const profit = price - hpp
  const marginPct = price > 0 ? Math.round((profit / price) * 1000) / 10 : 0
  return { batchCost: cost, portions: portions(product), hpp, price, profit, marginPct }
}

/** Produk yang memakai bahan tertentu. */
export function productsUsing(ingredientId, products) {
  return products.filter(product => (product.lines ?? []).some(line => line.ingredientId === ingredientId))
}

/**
 * Dampak perubahan harga satu bahan terhadap setiap produk yang memakainya.
 * Dipakai untuk pratinjau sebelum harga disimpan.
 */
export function priceImpact(ingredientId, newPrice, products, ingredients) {
  const next = { ...ingredients, [ingredientId]: { ...ingredients[ingredientId], price: num(newPrice) } }
  return productsUsing(ingredientId, products).map(product => {
    const before = summarize(product, ingredients)
    const after = summarize(product, next)
    return {
      id: product.id,
      name: product.name,
      hppBefore: before.hpp,
      hppAfter: after.hpp,
      priceBefore: before.price,
      priceAfter: after.price,
      profitBefore: before.profit,
      profitAfter: after.profit,
    }
  })
}

export function validateIngredient(input) {
  const errors = []
  if (!String(input.name ?? '').trim()) errors.push('Nama bahan wajib diisi.')
  if (String(input.price ?? '').trim() === '' || num(input.price) < 0) errors.push('Harga bahan harus angka 0 atau lebih.')
  if (String(input.density ?? '').trim() !== '') {
    const value = num(input.density)
    if (!hasDensity(input.density) || value > 25) errors.push('Berat jenis harus antara 0 dan 25 gram per ml.')
  }
  return errors
}

export function validateProduct(product, ingredients) {
  const errors = []
  if (!String(product.name ?? '').trim()) errors.push('Nama produk wajib diisi.')
  if (!(Math.floor(num(product.yield)) >= 1)) errors.push('Jumlah porsi per resep minimal 1.')
  if (num(product.extraCost) < 0) errors.push('Biaya lain tidak boleh negatif.')
  if (!(product.lines ?? []).length) errors.push('Tambahkan minimal satu bahan ke resep.')
  if ((product.lines ?? []).length > MAX_LINES) errors.push(`Resep maksimal ${MAX_LINES} bahan.`)
  for (const line of product.lines ?? []) {
    if (!line.ingredientId) errors.push('Pilih bahan untuk setiap baris resep.')
    else if (!ingredients[line.ingredientId]) errors.push('Ada bahan yang sudah dihapus. Pilih ulang bahannya.')
    else if (lineQuantity(line, ingredients[line.ingredientId]) === null) {
      const ingredient = ingredients[line.ingredientId]
      errors.push(`Satuan ${unitLabel(line.unit)} tidak cocok dengan satuan ${unitLabel(ingredient.unit)} untuk ${ingredient.name}. Pilih satuan yang sejenis, atau isi berat jenis bahan untuk berat ke volume.`)
    }
    if (!(num(line.qty) > 0)) errors.push('Jumlah pakai setiap bahan harus lebih dari 0.')
  }
  if (!Object.hasOwn(MARGIN_MODES, product.mode)) errors.push('Pilih cara menentukan keuntungan.')
  if (num(product.value) < 0) errors.push('Nilai keuntungan tidak boleh negatif.')
  if (!ROUND_STEPS.includes(Number(product.roundTo))) errors.push('Pilih pembulatan harga jual yang tersedia.')
  return errors
}

