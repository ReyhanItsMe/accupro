/**
 * Penyimpanan Pembagian Keuntungan lewat app_settings (perintah set_setting dan get_all_settings).
 * Tanpa migrasi skema. Setiap item disimpan per kunci supaya tetap di bawah batas 64 KB per nilai.
 *   costing.bahan.<id>   : bahan dan harganya, beserta riwayat harga
 *   costing.produk.<id>  : resep, biaya lain, dan aturan keuntungan
 *   costing.foto.<id>    : foto produk (data URL WebP)
 * Menulis nilai kosong berarti menghapus item.
 */
import { callBackend } from './tauriBridge.js'

const PREFIX = 'costing.'
export const HISTORY_LIMIT = 20

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

export async function loadCosting() {
  const all = await callBackend('get_all_settings')
  const ingredients = []
  const products = []
  const photos = {}
  for (const [key, value] of Object.entries(all ?? {})) {
    if (!key.startsWith(PREFIX) || !value) continue
    try {
      if (key.startsWith(`${PREFIX}bahan.`)) ingredients.push(JSON.parse(value))
      else if (key.startsWith(`${PREFIX}produk.`)) products.push(JSON.parse(value))
      else if (key.startsWith(`${PREFIX}foto.`)) photos[key.slice(`${PREFIX}foto.`.length)] = value
    } catch {
      // Catatan yang rusak dilewati supaya halaman tetap bisa dibuka.
    }
  }
  const byName = (a, b) => String(a.name).localeCompare(String(b.name), 'id-ID')
  return { ingredients: ingredients.sort(byName), products: products.sort(byName), photos }
}

function put(key, value) {
  return callBackend('set_setting', { key, value })
}

export function saveIngredient(record) {
  return put(`${PREFIX}bahan.${record.id}`, JSON.stringify(record))
}

export function deleteIngredient(id) {
  return put(`${PREFIX}bahan.${id}`, '')
}

export function saveProduct(record) {
  return put(`${PREFIX}produk.${record.id}`, JSON.stringify(record))
}

export async function deleteProduct(id) {
  await put(`${PREFIX}produk.${id}`, '')
  await put(`${PREFIX}foto.${id}`, '')
}

export function savePhoto(id, dataUrl) {
  return put(`${PREFIX}foto.${id}`, dataUrl ?? '')
}
