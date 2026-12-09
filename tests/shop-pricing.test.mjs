import test from 'node:test'
import assert from 'node:assert/strict'
import { priceCart, baseQtyByProduct } from '../src/pages/shop/shopPricing.js'

const kopi = { id: 'p1', name: 'Kopi', price: 15000, wholesale: [], promo: null }
const sabun = { id: 'p2', name: 'Sabun', price: 10000, wholesale: [{ min_qty: 12, unit_price: 8000 }], promo: null }
const teh = { id: 'p3', name: 'Teh', price: 15000, wholesale: [{ min_qty: 5, unit_price: 12000 }], promo: { kind: 'PERCENT', value: 1000 } }

test('normal price when nothing applies', () => {
  const out = priceCart([{ key: 'a', product: kopi, pack: null, packs: 2 }])
  assert.equal(out.subtotal, 30000)
  assert.equal(out.lines[0].source, 'NORMAL')
})

test('wholesale tier applies on total base quantity across lines', () => {
  const out = priceCart([
    { key: 'a', product: sabun, pack: null, packs: 6 },
    { key: 'b', product: sabun, pack: { multiplier: 6, price_override: 0, barcode: 'X' }, packs: 1 },
  ])
  assert.equal(out.lines[0].source, 'WHOLESALE')
  assert.equal(out.subtotal, 12 * 8000)
})

test('promotion beats wholesale: 10 percent off normal price', () => {
  const out = priceCart([{ key: 'a', product: teh, pack: null, packs: 10 }])
  assert.equal(out.lines[0].source, 'PROMOTION')
  assert.equal(out.lines[0].unit, 13500)
  assert.equal(out.subtotal, 135000)
})

test('pack barcode uses override per base unit', () => {
  const out = priceCart([{ key: 'a', product: kopi, pack: { multiplier: 6, price_override: 60000 }, packs: 2 }])
  assert.equal(out.lines[0].base, 12)
  assert.equal(out.lines[0].unit, 10000)
  assert.equal(out.subtotal, 120000)
})

test('base quantity per product sums pack and plain lines', () => {
  const q = baseQtyByProduct([
    { key: 'a', product: sabun, pack: null, packs: 3 },
    { key: 'b', product: sabun, pack: { multiplier: 2 }, packs: 4 },
  ])
  assert.equal(q.p2, 11)
})
