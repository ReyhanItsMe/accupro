import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pricePlans, formatPrice } from '../src/config/pricing.js'

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')

test('lima paket offline sesuai harga dan durasi token manual', () => {
  assert.deepEqual(pricePlans.map(({ label, price, days }) => [label, price, days]), [
    ['1 Bulan', 15_000, 30],
    ['2 Bulan', 25_000, 60],
    ['3 Bulan', 35_000, 90],
    ['6 Bulan', 60_000, 180],
    ['1 Tahun', 100_000, 365],
  ])
  assert.equal(formatPrice(15_000), 'Rp 15.000')
  assert.equal(formatPrice(100_000), 'Rp 100.000')
})

test('pricelist adalah rute publik dan dapat dibuka sebelum aktivasi', () => {
  const app = read('src/App.jsx')
  const page = read('src/pages/license/PriceListPage.jsx')
  assert.match(app, /<Route path="pricelist" element={<PriceListPage \/>} \/>/)
  assert.ok(app.indexOf('<Route path="pricelist"') < app.indexOf('<Route element={<ProtectedRoute />}>'))
  assert.match(read('src/pages/license/PaidGate.jsx'), /to="\/pricelist"/)
  assert.match(read('src/pages/settings/SettingsPage.jsx'), /to="\/pricelist"/)
  assert.match(page, /--app-safe-top/)
  assert.match(page, /--app-safe-bottom/)
  assert.match(page, /VITE_ADMIN_WHATSAPP/)
  assert.doesNotMatch(read('src-tauri/src/services/license_service.rs'), /15_000|25_000|35_000|60_000|100_000/)
})
