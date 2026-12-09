import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'

const read = path => readFile(new URL(path, import.meta.url), 'utf8')
const shopFiles = (await readdir(new URL('../src/pages/shop/', import.meta.url)))
  .filter(name => name.endsWith('.jsx') || name.endsWith('.js'))

test('kasir lives at /shop and the sidebar entry points there', async () => {
  const app = await read('../src/App.jsx')
  assert.match(app, /path="shop" element=\{<ShopPage section="kasir" \/>\}/)
  for (const section of ['produk', 'riwayat', 'shift', 'pelanggan', 'laporan', 'pengaturan']) {
    assert.match(app, new RegExp(`path="shop/${section}" element=\\{<ShopPage section="${section}" />\\}`))
  }
  assert.doesNotMatch(app, /path="kasir"/)
  const sidebar = await read('../src/components/organisms/Sidebar.jsx')
  assert.match(sidebar, /SHOP_SIDEBAR_SECTION/)
  const nav = await read('../src/config/navItems.js')
  for (const to of ['/shop', '/shop/produk', '/shop/riwayat', '/shop/shift', '/shop/pelanggan', '/shop/laporan', '/shop/pengaturan']) {
    assert.ok(nav.includes(`to: '${to}'`), `sidebar item for ${to} missing`)
  }
  assert.doesNotMatch(nav + sidebar, /Mode toko/)
})

test('every backend command used by the cashier UI is registered in the Go dispatcher', async () => {
  const handlers = (await read('../backend-go/internal/handlers/handlers.go')) + (await read('../backend-go/internal/handlers/shop_commands.go'))
  const used = new Set()
  for (const file of shopFiles) {
    const source = await read(`../src/pages/shop/${file}`)
    for (const match of source.matchAll(/callBackend\('([a-z_]+)'/g)) used.add(match[1])
  }
  assert.ok(used.size >= 6, `expected cashier commands, found ${[...used].join(', ')}`)
  for (const name of used) {
    assert.ok(handlers.includes(`case "${name}":`), `handlers.go has no case for ${name}`)
  }
})

test('cashier UI never uses native dialogs or raw select elements', async () => {
  for (const file of shopFiles) {
    const source = await read(`../src/pages/shop/${file}`)
    assert.doesNotMatch(source, /window\.(confirm|alert|prompt)|\b(confirm|alert|prompt)\(/, file)
    assert.doesNotMatch(source, /<select[\s>]/, file)
    assert.doesNotMatch(source, /\u2014/, file)
  }
})

// Kontrak diubah: kasir kini memuat katalog dan pengaturan saat dibuka, dan memanggil backend untuk
// transaksi, keranjang tahan, dan shift. Alasan: fitur paket, grosir, promo, pelanggan, dan shift.
// Yang tetap dijaga: jalur scan dan ketukan (stockProblem sampai akhir addLine/changePacks) tidak pernah memanggil backend.
test('cashier loads the catalog on open and the scan path never calls the backend', async () => {
  const cashier = await read('../src/pages/shop/CashierTab.jsx')
  const calls = new Set([...cashier.matchAll(/callBackend\('([a-z_]+)'/g)].map(m => m[1]))
  for (const name of ['get_shop_products', 'get_shop_customers', 'get_shop_shift', 'get_shop_settings', 'get_shop_held_carts', 'create_shop_sale']) {
    assert.ok(calls.has(name), `missing ${name}`)
  }
  const scanStart = cashier.indexOf('function stockProblem')
  const scanEnd = cashier.indexOf('function updatePayment')
  assert.ok(scanStart > 0 && scanEnd > scanStart, 'scan path markers not found')
  const scanPath = cashier.slice(scanStart, scanEnd)
  assert.doesNotMatch(scanPath, /callBackend\(/, 'scan, tap, or quantity path must not call the backend')
  assert.match(cashier, /product\.barcode === code/)
  assert.match(cashier, /\(product\.packs \?\? \[\]\)\.find\(b => b\.barcode === code\)/)
  assert.match(cashier, /idempotency_key: saleKey/)
})


test('sale payload never carries a client-side price', async () => {
  const cashier = await read('../src/pages/shop/CashierTab.jsx')
  const payload = cashier.slice(cashier.indexOf("callBackend('create_shop_sale'"), cashier.indexOf('setReceipt(sale)'))
  assert.doesNotMatch(payload, /price/)
  assert.match(payload, /product_id: line\.productId, quantity: line\.packs/)
  assert.match(payload, /barcode: line\.pack\.barcode, quantity: line\.packs/)
})
