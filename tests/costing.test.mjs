import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { batchCost, lineBreakdown, lineCost, num, priceImpact, sellingPrice, summarize, unitCost, validateIngredient, validateProduct } from '../src/utils/costing.js'
import { PHOTO_MAX_CHARS } from '../src/utils/costing.js'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

// Contoh brownies: tepung 500 gram, coklat 250 gram, telur 6 butir, biaya lain Rp 5.000, hasil 12 porsi.
const ingredients = {
  tepung: { id: 'tepung', name: 'Tepung', unit: 'gram', price: 15 },
  coklat: { id: 'coklat', name: 'Coklat', unit: 'gram', price: 120 },
  telur: { id: 'telur', name: 'Telur', unit: 'butir', price: 2500 },
}
const brownies = {
  id: 'brownies', name: 'Brownies', yield: 12, extraCost: 5000,
  lines: [
    { ingredientId: 'tepung', qty: 500 },
    { ingredientId: 'coklat', qty: 250 },
    { ingredientId: 'telur', qty: 6 },
  ],
  mode: 'nominal', value: 2000, roundTo: 100,
}

test('HPP per porsi dihitung dari semua bahan dan biaya lain', () => {
  assert.equal(batchCost(brownies, ingredients), 57500)
  assert.equal(unitCost(brownies, ingredients), 4792)
})

test('keuntungan nominal ditambahkan ke HPP lalu dibulatkan ke atas', () => {
  const summary = summarize(brownies, ingredients)
  assert.equal(summary.price, 6800)
  assert.equal(summary.profit, 2008)
  assert.equal(summary.marginPct, 29.5)
})

test('keuntungan persen dihitung dari HPP', () => {
  assert.equal(sellingPrice({ ...brownies, mode: 'percent', value: 50 }, 4792), 7200)
})

test('harga tetap dipakai apa adanya dan laba dihitung dari selisihnya', () => {
  const summary = summarize({ ...brownies, mode: 'fixed', value: 8000 }, ingredients)
  assert.equal(summary.price, 8000)
  assert.equal(summary.profit, 3208)
  assert.equal(summary.marginPct, 40.1)
})

test('kenaikan harga bahan menaikkan HPP dan pratinjau dampaknya sebelum disimpan', () => {
  const [impact] = priceImpact('coklat', 150, [brownies], ingredients)
  assert.equal(impact.hppBefore, 4792)
  assert.equal(impact.hppAfter, 5417)
  assert.equal(impact.priceBefore, 6800)
  assert.equal(impact.priceAfter, 7500)
  // Harga bahan asli tidak ikut berubah karena pratinjau tidak menyimpan apa pun.
  assert.equal(ingredients.coklat.price, 120)
})

test('bahan yang tidak dipakai produk mana pun tidak menghasilkan dampak', () => {
  assert.deepEqual(priceImpact('telur', 3000, [{ ...brownies, lines: [{ ingredientId: 'tepung', qty: 1 }] }], ingredients), [])
})

test('angka dari input menerima koma dan nilai tidak valid menjadi 0', () => {
  assert.equal(num('1,5'), 1.5)
  assert.equal(num(''), 0)
  assert.equal(num('abc'), 0)
})

test('validasi produk menolak data yang tidak masuk akal', () => {
  const errors = validateProduct({ name: ' ', yield: '0', extraCost: '0', lines: [{ ingredientId: '', qty: '' }], mode: 'nominal', value: '0', roundTo: 100 }, ingredients)
  assert.ok(errors.includes('Nama produk wajib diisi.'))
  assert.ok(errors.includes('Jumlah porsi per resep minimal 1.'))
  assert.ok(errors.includes('Pilih bahan untuk setiap baris resep.'))
  assert.deepEqual(validateProduct(brownies, ingredients), [])
  assert.ok(validateProduct({ ...brownies, roundTo: 50 }, ingredients).includes('Pilih pembulatan harga jual yang tersedia.'))
  assert.ok(validateProduct({ ...brownies, lines: [{ ingredientId: 'hilang', qty: 1 }] }, ingredients).some(message => message.includes('sudah dihapus')))
})

test('validasi bahan mewajibkan nama dan harga non-negatif', () => {
  assert.equal(validateIngredient({ name: 'Gula', price: '0' }).length, 0)
  assert.equal(validateIngredient({ name: '', price: '' }).length, 2)
  assert.equal(validateIngredient({ name: 'Gula', price: '-1' }).length, 1)
})

test('batas foto berada di bawah batas nilai set_setting (64 KB)', () => {
  assert.ok(PHOTO_MAX_CHARS > 0)
  assert.ok(PHOTO_MAX_CHARS < 65536)
})

test('Pembagian Keuntungan memakai form tanpa validasi bawaan, tanpa dialog native, dan tanpa select mentah', () => {
  const page = read('src/pages/tools/CostingPage.jsx')
  for (const match of page.matchAll(/<form\b([^>]*)>/g)) assert.match(match[1], /\bnoValidate\b/)
  assert.doesNotMatch(page, /window\.(confirm|alert|prompt)/)
  assert.doesNotMatch(page, /<select\b/)
  assert.match(page, /useConfirmDialog/)
})

test('data Pembagian Keuntungan disimpan lewat backend dan tidak memakai localStorage', () => {
  const service = read('src/services/costingService.js')
  assert.match(service, /callBackend\('set_setting'/)
  assert.match(service, /callBackend\('get_all_settings'\)/)
  assert.doesNotMatch(service, /localStorage/)
  assert.match(service, /costing\.bahan\./)
  assert.match(service, /costing\.produk\./)
  assert.match(service, /costing\.foto\./)
})

test('rute dan item menu Pembagian Keuntungan terdaftar', () => {
  assert.match(read('src/App.jsx'), /path="tools\/pembagian-keuntungan"/)
  assert.match(read('src/config/navItems.js'), /to: '\/tools\/pembagian-keuntungan'/)
})

// Satuan: bahan dibeli dalam satuan tertentu, resep boleh memakai satuan lain yang sejenis.
const priced = {
  gula: { id: 'gula', name: 'Gula pasir', unit: 'kg', price: 16000 },
  coklatKg: { id: 'coklatKg', name: 'Coklat batang', unit: 'kg', price: 120000 },
  minyak: { id: 'minyak', name: 'Minyak goreng', unit: 'l', price: 20000 },
  susu: { id: 'susu', name: 'Susu cair', unit: 'l', price: 18000, density: 1.03 },
  telurButir: { id: 'telurButir', name: 'Telur', unit: 'butir', price: 2500 },
}
const recipe = lines => ({ id: 'r', name: 'Resep uji', yield: 1, extraCost: 0, lines, mode: 'nominal', value: 0, roundTo: 1 })

test('harga per kg dihitung dalam gram: Rp 120.000 per kg, 250 gram = Rp 30.000', () => {
  assert.equal(lineCost({ ingredientId: 'coklatKg', qty: 250, unit: 'g' }, priced.coklatKg), 30000)
  const breakdown = lineBreakdown({ ingredientId: 'coklatKg', qty: 250, unit: 'g' }, priced.coklatKg)
  assert.equal(breakdown.purchaseQty, 0.25)
  assert.equal(breakdown.cost, 30000)
  assert.equal(breakdown.sameUnit, false)
})

test('harga per liter dengan sendok makan: 2 sdm minyak = 30 ml = Rp 600', () => {
  assert.equal(lineCost({ ingredientId: 'minyak', qty: 2, unit: 'sdm' }, priced.minyak), 600)
})

test('berat ke volume memakai berat jenis: 500 gram susu (1,03) dari harga per liter = Rp 8.738', () => {
  assert.equal(lineCost({ ingredientId: 'susu', qty: 500, unit: 'g' }, priced.susu), 8738)
})

test('satuan resep kosong memakai satuan bahan dan data lama tetap sama', () => {
  assert.equal(lineCost({ ingredientId: 'gula', qty: 2 }, priced.gula), 32000)
  assert.equal(lineCost({ ingredientId: 'gula', qty: 2, unit: '' }, priced.gula), 32000)
})

test('satuan yang tidak sejenis ditolak tanpa berat jenis, dan biayanya nol', () => {
  const line = { ingredientId: 'gula', qty: 1, unit: 'sdm' }
  assert.equal(lineCost(line, priced.gula), 0)
  const errors = validateProduct(recipe([line]), priced)
  assert.ok(errors.some(message => message.includes('tidak cocok') && message.includes('Gula pasir')))
  assert.deepEqual(validateProduct(recipe([{ ingredientId: 'susu', qty: 1, unit: 'g' }]), priced), [])
})

test('satuan hitungan tidak dikonversi ke berat atau volume', () => {
  assert.equal(validateProduct(recipe([{ ingredientId: 'telurButir', qty: 2, unit: 'g' }]), priced).length, 1)
  assert.equal(lineCost({ ingredientId: 'telurButir', qty: 2, unit: 'g' }, priced.telurButir), 0)
})

test('resep dengan campuran satuan dijumlahkan dalam satuan bahan masing-masing', () => {
  // Gula 250 g = Rp 4.000, minyak 2 sdm = Rp 600, telur 3 butir = Rp 7.500, biaya lain Rp 0, 1 porsi.
  const product = recipe([
    { ingredientId: 'gula', qty: 250, unit: 'g' },
    { ingredientId: 'minyak', qty: 2, unit: 'sdm' },
    { ingredientId: 'telurButir', qty: 3, unit: '' },
  ])
  assert.equal(batchCost(product, priced), 12100)
  assert.deepEqual(validateProduct(product, priced), [])
})

test('berat jenis harus angka positif dan wajar', () => {
  assert.equal(validateIngredient({ name: 'Susu', price: '1', density: '1,03' }).length, 0)
  assert.equal(validateIngredient({ name: 'Susu', price: '1', density: '0' }).length, 1)
  assert.equal(validateIngredient({ name: 'Susu', price: '1', density: '30' }).length, 1)
  assert.equal(validateIngredient({ name: 'Susu', price: '1', density: '' }).length, 0)
})

test('halaman Pembagian Keuntungan memakai pilihan satuan dan rumus per baris', () => {
  const page = read('src/pages/tools/CostingPage.jsx')
  assert.match(page, /costing-ing-density/)
  assert.match(page, /costing-lineunit-/)
  assert.match(page, /LineMath/)
  assert.match(page, /PriceGuide/)
  assert.doesNotMatch(page, /<select\b/)
})
