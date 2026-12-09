/**
 * Salinan aturan harga backend (promo > grosir > harga paket > normal), hanya untuk menampilkan keranjang.
 * Backend tetap menghitung angka final saat transaksi disimpan. Semua nilai dalam rupiah bulat.
 */

export const SOURCE_LABEL = {
  NORMAL: 'Harga normal',
  OVERRIDE: 'Harga paket',
  WHOLESALE: 'Harga grosir',
  PROMOTION: 'Promo',
}

/** Harga per satuan dasar untuk satu baris keranjang. */
export function unitPriceFor(product, pack, baseTotal) {
  const multiplier = pack?.multiplier ?? 1
  let unit = product.price
  let source = 'NORMAL'
  if (pack && pack.price_override > 0) {
    unit = Math.floor(pack.price_override / multiplier)
    source = 'OVERRIDE'
  }
  const promo = product.promo
  if (promo) {
    const next = promo.kind === 'PERCENT'
      ? Math.floor((product.price * (10000 - promo.value)) / 10000)
      : product.price - promo.value
    return { unit: next, source: 'PROMOTION' }
  }
  const tiers = product.wholesale ?? []
  let tier = null
  for (const t of tiers) {
    if (t.min_qty <= baseTotal && (!tier || t.min_qty > tier.min_qty)) tier = t
  }
  if (tier) return { unit: tier.unit_price, source: 'WHOLESALE' }
  return { unit, source }
}

/**
 * lines: [{ key, product, pack|null, packs }]. Mengembalikan baris bernilai dan subtotal.
 * Jumlah dasar per produk dijumlahkan lintas baris, seperti backend.
 */
export function priceCart(lines) {
  const baseByProduct = {}
  for (const line of lines) {
    const base = line.packs * (line.pack?.multiplier ?? 1)
    baseByProduct[line.product.id] = (baseByProduct[line.product.id] ?? 0) + base
  }
  let subtotal = 0
  const priced = lines.map(line => {
    const base = line.packs * (line.pack?.multiplier ?? 1)
    const { unit, source } = unitPriceFor(line.product, line.pack, baseByProduct[line.product.id])
    const gross = base * unit
    subtotal += gross
    return { key: line.key, base, unit, gross, source }
  })
  return { lines: priced, subtotal }
}

/** Stok yang dipakai per produk (satuan dasar), untuk mencegah tombol tambah melebihi stok di layar. */
export function baseQtyByProduct(lines) {
  const out = {}
  for (const line of lines) {
    out[line.product.id] = (out[line.product.id] ?? 0) + line.packs * (line.pack?.multiplier ?? 1)
  }
  return out
}
