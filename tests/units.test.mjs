import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  UnitError, canConvert, compatibleUnits, convert, findUnit, formatQty, formatUnitPrice, hasDensity, priceTable,
  resolveUnit, sameUnit, unitCode, unitLabel,
} from '../src/utils/units.js'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const near = (actual, expected, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`)

test('berat: kilogram, ons, pon, dan gram saling terkonversi', () => {
  assert.equal(convert(1, 'kg', 'g'), 1000)
  assert.equal(convert(1, 'kg', 'ons'), 10)
  assert.equal(convert(1, 'ons', 'g'), 100)
  assert.equal(convert(1, 'pon', 'g'), 500)
  assert.equal(convert(250, 'g', 'kg'), 0.25)
  assert.equal(convert(500, 'mg', 'g'), 0.5)
  assert.equal(convert(2, 'kuintal', 'kg'), 200)
  assert.equal(convert(1, 'ton', 'kg'), 1000)
})

test('berat imperial memakai faktor resmi', () => {
  near(convert(1, 'lb', 'g'), 453.59237, 1e-9)
  near(convert(1, 'oz', 'g'), 28.349523125, 1e-9)
})

test('volume: liter, mililiter, sendok makan, sendok teh, dan galon', () => {
  assert.equal(convert(1, 'l', 'ml'), 1000)
  assert.equal(convert(250, 'ml', 'l'), 0.25)
  assert.equal(convert(2, 'sdm', 'ml'), 30)
  assert.equal(convert(3, 'sdt', 'ml'), 15)
  near(convert(1, 'galon', 'l'), 3.785411784, 1e-9)
  assert.equal(convert(1, 'dl', 'cl'), 10)
})

test('nilai yang sama tetap sama walau satuannya dipilih ulang', () => {
  assert.equal(convert(7.5, 'kg', 'kg'), 7.5)
  assert.equal(convert(12, 'butir', 'butir'), 12)
})

test('satuan dikenali dari kode, singkatan, nama, dan alias tanpa membedakan huruf besar', () => {
  assert.equal(findUnit('Gram').code, 'g')
  assert.equal(findUnit('KG').code, 'kg')
  assert.equal(findUnit('kilogram').code, 'kg')
  assert.equal(findUnit('Liter').code, 'l')
  assert.equal(findUnit('ltr').code, 'l')
  assert.equal(findUnit('sendok makan').code, 'sdm')
  assert.equal(findUnit('pc').code, 'pcs')
  assert.equal(findUnit('karton'), null)
})

test('data lama dengan satuan teks tetap terbaca dan disimpan sebagai kode', () => {
  assert.equal(unitCode('gram'), 'g')
  assert.equal(unitCode(' Liter '), 'l')
  assert.equal(unitCode('karton'), 'karton')
  assert.equal(unitLabel('gram'), 'g')
  assert.equal(sameUnit('gram', 'g'), true)
  assert.equal(sameUnit('', ''), true)
  assert.equal(sameUnit('', 'g'), false)
})

test('berat dan volume hanya bisa diubah dengan berat jenis', () => {
  assert.equal(canConvert('kg', 'l', undefined), false)
  assert.equal(canConvert('kg', 'l', 0), false)
  assert.equal(canConvert('kg', 'l', 1), true)
  // Air: 1 liter = 1 kg. Susu 1,03: 1 liter = 1,03 kg.
  near(convert(1, 'l', 'kg', 1), 1)
  near(convert(1, 'l', 'kg', 1.03), 1.03)
  // 500 g susu dengan berat jenis 1,03 = 485,44 ml.
  near(convert(500, 'g', 'ml', 1.03), 500 / 1.03, 1e-6)
  near(convert(500, 'g', 'l', 1.03), 0.48543689, 1e-7)
})

test('konversi berat ke volume tanpa berat jenis menjelaskan apa yang kurang', () => {
  assert.throws(() => convert(1, 'kg', 'l'), error => error instanceof UnitError && /berat jenis/.test(error.message))
})

test('hitungan hanya cocok dengan dirinya sendiri', () => {
  assert.equal(canConvert('butir', 'buah'), false)
  assert.equal(canConvert('butir', 'g', 1), false)
  assert.throws(() => convert(3, 'butir', 'buah'), UnitError)
})

test('satuan teks bebas hanya cocok dengan teks yang sama', () => {
  assert.equal(canConvert('karton', 'karton'), true)
  assert.equal(canConvert('karton', 'g', 1), false)
  assert.equal(convert(2, 'karton', 'karton'), 2)
})

test('pilihan satuan untuk resep mengikuti keluarga satuan dan berat jenis', () => {
  const massCodes = compatibleUnits('kg').map(unit => unit.code)
  assert.ok(massCodes.includes('g') && massCodes.includes('ons'))
  assert.ok(!massCodes.includes('ml'))
  assert.ok(compatibleUnits('kg', 1.03).some(unit => unit.code === 'l'))
  assert.deepEqual(compatibleUnits('butir', 1), [])
  assert.deepEqual(compatibleUnits('karton'), [])
})

test('tabel harga per satuan: Rp 120.000 per kg = Rp 120 per gram', () => {
  const rows = priceTable(120000, 1, 'kg', undefined)
  const gram = rows.find(row => row.code === 'g')
  assert.equal(gram.perUnit, 120)
  assert.equal(gram.amount, 1000)
  assert.equal(gram.rate, 1000)
  assert.equal(rows.some(row => row.code === 'kg'), false)
  assert.equal(rows.some(row => row.code === 'ml'), false)
})

test('tabel harga per satuan dengan berat jenis juga menampilkan volume', () => {
  const rows = priceTable(18000, 1, 'l', 1.03)
  const gram = rows.find(row => row.code === 'g')
  near(gram.perUnit, 18000 / 1030, 1e-9)
  assert.ok(rows.some(row => row.code === 'ml'))
  assert.ok(rows.some(row => row.code === 'sdm'))
})

test('harga per satuan dari jumlah lebih dari satu', () => {
  // Rp 85.000 untuk 1,5 kg = Rp 56,67 per gram
  const [gram] = priceTable(85000, 1.5, 'kg', undefined, ['g'])
  near(gram.perUnit, 85000 / 1500, 1e-9)
})

test('angka hasil tidak menampilkan noise pembulatan biner', () => {
  assert.equal(convert(1.1, 'kg', 'g'), 1100)
  assert.equal(convert(1, 'ons', 'kg'), 0.1)
  assert.equal(convert(3, 'sdm', 'l'), 0.045)
})

test('format angka memakai pemisah Indonesia dan tetap terbaca untuk nilai kecil', () => {
  assert.equal(formatQty(1234.5), '1.234,5')
  assert.equal(formatQty(1000), '1.000')
  assert.equal(formatQty(0.00005), '0,00005')
  assert.equal(formatUnitPrice(120), 'Rp 120')
  assert.equal(formatUnitPrice(0.12), 'Rp 0,12')
  assert.equal(formatUnitPrice(56.6666), 'Rp 56,67')
})

test('berat jenis harus angka positif', () => {
  assert.equal(hasDensity('1,03'), true)
  assert.equal(hasDensity('0'), false)
  assert.equal(hasDensity(''), false)
  assert.equal(hasDensity('abc'), false)
  assert.equal(resolveUnit(''), null)
})

test('halaman konversi terdaftar di rute dan menu Kalkulator, dan memakai atom UI', () => {
  assert.match(read('src/App.jsx'), /path="tools\/konversi-satuan"/)
  assert.match(read('src/config/navItems.js'), /to: '\/tools\/konversi-satuan'/)
  const page = read('src/pages/tools/UnitConverterPage.jsx')
  assert.doesNotMatch(page, /<select\b/)
  assert.doesNotMatch(page, /window\.(confirm|alert|prompt)/)
  for (const match of page.matchAll(/<form\b([^>]*)>/g)) assert.match(match[1], /\bnoValidate\b/)
  assert.doesNotMatch(read('src/utils/units.js') + read('src/pages/tools/UnitConverterPage.jsx'), /—/)
})
