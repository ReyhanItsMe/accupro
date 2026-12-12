import { useCallback, useEffect, useMemo, useState } from 'react'
import { FiMinus, FiPlus, FiTrash2 } from 'react-icons/fi'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { formatRupiah } from '../../utils/formatters.js'
import useConfirmDialog from '../../hooks/useConfirmDialog.jsx'
import Button from '../../components/atoms/Button.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import ShopReceipt from './ShopReceipt.jsx'
import { priceCart, baseQtyByProduct, SOURCE_LABEL } from './shopPricing.js'
import { METHOD_OPTIONS, newKey, todayISO, toInt } from './shopUtils.js'
import FormHelp from '../../components/molecules/FormHelp.jsx'

/**
 * Layar kasir: cari atau scan barcode (satuan atau paket), keranjang, pelanggan (kredit), keranjang tahan, lalu bayar.
 * Katalog dibaca sekali saat dibuka dan sesudah transaksi; scan dan ketukan tidak memanggil backend.
 */
export default function CashierTab({ onSaved }) {
  const ready = isRealBackend()
  const { requestConfirmation, confirmationDialog } = useConfirmDialog()
  const [products, setProducts] = useState([])
  const [customers, setCustomers] = useState([])
  const [shift, setShift] = useState({ open: false, shift: null })
  const [settings, setSettings] = useState(null)
  const [held, setHeld] = useState([])
  const [query, setQuery] = useState('')
  const [cart, setCart] = useState([])
  const [customerId, setCustomerId] = useState('')
  const [discount, setDiscount] = useState('')
  const [payments, setPayments] = useState([{ method: 'CASH', amount: '' }])
  const [note, setNote] = useState('')
  const [showPayment, setShowPayment] = useState(false)
  const [holdLabel, setHoldLabel] = useState(null)
  const [saleKey, setSaleKey] = useState(newKey)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [receipt, setReceipt] = useState(null)

  const load = useCallback(async () => {
    if (!ready) return
    try {
      const [catalog, customerList, shiftState, shopSettings, heldCarts] = await Promise.all([
        callBackend('get_shop_products'),
        callBackend('get_shop_customers'),
        callBackend('get_shop_shift'),
        callBackend('get_shop_settings'),
        callBackend('get_shop_held_carts'),
      ])
      setProducts(catalog)
      setCustomers(customerList.filter(c => c.is_active))
      setShift(shiftState)
      setSettings(shopSettings)
      setHeld(heldCarts)
    } catch (e) {
      setError(e.message)
    }
  }, [ready])

  useEffect(() => { void Promise.resolve().then(load) }, [load])

  const byId = useMemo(() => Object.fromEntries(products.map(p => [p.id, p])), [products])
  const cartLines = useMemo(() => cart
    .map(l => ({ key: l.key, product: byId[l.productId], pack: l.pack, packs: l.packs }))
    .filter(l => l.product), [cart, byId])
  const priced = useMemo(() => priceCart(cartLines), [cartLines])
  const pricedByKey = Object.fromEntries(priced.lines.map(l => [l.key, l]))

  const subtotal = priced.subtotal
  const discountValue = Math.min(toInt(discount), subtotal)
  const total = subtotal - discountValue
  const tendered = payments.reduce((sum, p) => sum + toInt(p.amount), 0)
  const cashTendered = payments.filter(p => p.method === 'CASH').reduce((sum, p) => sum + toInt(p.amount), 0)
  const creditTendered = payments.filter(p => p.method === 'CREDIT').reduce((sum, p) => sum + toInt(p.amount), 0)
  const change = Math.max(0, tendered - total)
  const remaining = Math.max(0, total - tendered)
  const shiftBlocked = Boolean(settings?.require_shift) && !shift.open
  const methodOptions = METHOD_OPTIONS.filter(m => m.value !== 'CREDIT' || customerId)

  function stockProblem(nextCart) {
    const lines = nextCart
      .map(l => ({ product: byId[l.productId], pack: l.pack, packs: l.packs }))
      .filter(l => l.product)
    const used = baseQtyByProduct(lines)
    for (const id of Object.keys(used)) {
      const product = byId[id]
      if (product.tracks_stock && used[id] > product.stock) return `Stok ${product.name} tinggal ${product.stock}`
    }
    return ''
  }

  /** Menambah satu satuan atau satu paket. Mengembalikan false bila stok tidak cukup. */
  function addLine(product, pack = null) {
    setError('')
    setFeedback('')
    const key = `${product.id}|${pack?.id ?? ''}`
    const found = cart.find(l => l.key === key)
    const next = found
      ? cart.map(l => l.key === key ? { ...l, packs: l.packs + 1 } : l)
      : [...cart, { key, productId: product.id, pack, packs: 1 }]
    const problem = stockProblem(next)
    if (problem) {
      setError(problem)
      return false
    }
    setCart(next)
    setReceipt(null)
    setFeedback(`Ditambahkan: ${product.name}${pack ? ` (paket ${pack.multiplier})` : ''}`)
    return true
  }

  function changePacks(key, delta) {
    setError('')
    const line = cart.find(l => l.key === key)
    if (!line) return
    const next = line.packs + delta < 1
      ? cart.filter(l => l.key !== key)
      : cart.map(l => l.key === key ? { ...l, packs: l.packs + delta } : l)
    const problem = stockProblem(next)
    if (problem) return setError(problem)
    setCart(next)
  }

  /** Scanner USB/Bluetooth mengetik lalu Enter. Barcode satuan atau paket yang cocok langsung masuk keranjang. */
  function onSearchKey(event) {
    if (event.key !== 'Enter') return
    event.preventDefault()
    const code = query.trim()
    if (!code) return
    for (const product of products) {
      if (!product.is_active) continue
      if (product.barcode && product.barcode === code) {
        if (addLine(product)) setQuery('')
        return
      }
      const pack = (product.packs ?? []).find(b => b.barcode === code)
      if (pack) {
        if (addLine(product, pack)) setQuery('')
        return
      }
    }
    setError(`Barcode "${code}" belum terdaftar. Tambahkan di tab Produk & stok.`)
  }

  const term = query.trim().toLowerCase()
  const active = products.filter(p => p.is_active)
  const visible = term
    ? active.filter(p => `${p.name} ${p.sku} ${p.barcode} ${(p.packs ?? []).map(b => b.barcode).join(' ')}`.toLowerCase().includes(term))
    : active

  function updatePayment(index, patch) {
    setPayments(payments.map((p, i) => i === index ? { ...p, ...patch } : p))
  }

  function fillRemaining(index) {
    const others = payments.reduce((sum, p, i) => i === index ? sum : sum + toInt(p.amount), 0)
    updatePayment(index, { amount: String(Math.max(0, total - others)) })
  }

  function resetSale() {
    setCart([])
    setDiscount('')
    setPayments([{ method: 'CASH', amount: '' }])
    setNote('')
    setCustomerId('')
    setShowPayment(false)
    setSaleKey(newKey())
  }

  async function save() {
    setError('')
    if (cart.length === 0) return
    if (shiftBlocked) return setError('Buka shift dahulu di tab Shift. Pengaturan kasir mewajibkan shift.')
    if (tendered < total) {
      setError(`Pembayaran belum cukup. Kurang ${formatRupiah(total - tendered)}.`)
      return
    }
    if (change > cashTendered) {
      setError('Kembalian hanya bisa diberikan dari pembayaran tunai.')
      return
    }
    if (creditTendered > 0 && !customerId) {
      setError('Pembayaran kredit membutuhkan pelanggan. Pilih pelanggan dahulu.')
      return
    }
    if (!await requestConfirmation({
      title: 'Simpan transaksi?',
      description: `Total ${formatRupiah(total)} akan dicatat ke pembukuan dan stok dikurangi. Transaksi ini bisa dibatalkan dari Riwayat.`,
      confirmLabel: 'Simpan transaksi',
    })) return
    setBusy(true)
    try {
      const sale = await callBackend('create_shop_sale', {
        idempotency_key: saleKey,
        transaction_date: todayISO(),
        items: cart.map(line => line.pack
          ? { barcode: line.pack.barcode, quantity: line.packs }
          : { product_id: line.productId, quantity: line.packs }),
        discount: discountValue,
        payments: payments.filter(p => toInt(p.amount) > 0).map(p => ({ method: p.method, amount: toInt(p.amount) })),
        note: note.trim(),
        customer_id: customerId,
      })
      setReceipt(sale)
      resetSale()
      await load()
      onSaved?.()
    } catch (e) {
      setError(e.message)
      await load()
    } finally {
      setBusy(false)
    }
  }

  async function holdCart() {
    setError('')
    const label = (holdLabel ?? '').trim()
    if (label.length < 1) return setError('Beri label keranjang tahan, misalnya nama meja.')
    setBusy(true)
    try {
      await callBackend('save_shop_held_cart', {
        label,
        customer_id: customerId,
        payload: JSON.stringify({
          items: cart.map(l => ({ productId: l.productId, packBarcodeId: l.pack?.id ?? '', packs: l.packs })),
          discount,
          note,
          customerId,
        }),
      })
      setHoldLabel(null)
      resetSale()
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function restoreHeld(entry) {
    if (cart.length > 0 && !await requestConfirmation({
      title: 'Ganti keranjang sekarang?',
      description: 'Keranjang yang sedang diisi akan diganti dengan keranjang tahan.',
      confirmLabel: 'Ganti keranjang',
      danger: true,
    })) return
    let data
    try {
      data = JSON.parse(entry.payload)
    } catch {
      return setError('Keranjang tahan ini rusak dan tidak bisa dilanjutkan.')
    }
    const restored = (data.items ?? []).flatMap(item => {
      const product = byId[item.productId]
      if (!product) return []
      const pack = item.packBarcodeId ? (product.packs ?? []).find(b => b.id === item.packBarcodeId) ?? null : null
      return [{ key: `${product.id}|${pack?.id ?? ''}`, productId: product.id, pack, packs: item.packs }]
    })
    const problem = stockProblem(restored)
    if (problem) return setError(problem)
    setCart(restored)
    setDiscount(data.discount ?? '')
    setNote(data.note ?? '')
    setCustomerId(data.customerId ?? '')
    setShowPayment(false)
    try {
      await callBackend('delete_shop_held_cart', { id: entry.id })
      await load()
    } catch (e) {
      setError(e.message)
    }
  }

  async function discardHeld(entry) {
    if (!await requestConfirmation({
      title: `Hapus keranjang "${entry.label}"?`,
      description: 'Keranjang tahan ini dihapus. Barang di dalamnya tidak ikut berubah.',
      confirmLabel: 'Hapus',
      danger: true,
    })) return
    try {
      await callBackend('delete_shop_held_cart', { id: entry.id })
      await load()
    } catch (e) {
      setError(e.message)
    }
  }

  if (!ready) {
    return <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Untuk memakai kasir, buka aplikasi AccuPro di Android.</p>
  }

  return <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
    <section aria-label="Katalog produk" className="space-y-4">
      {!shift.open && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
        Belum ada shift terbuka. {shiftBlocked ? 'Penjualan dikunci sampai shift dibuka di tab Shift.' : 'Buka shift di tab Shift untuk mencatat kas.'}
      </p>}
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <Input
            id="cashier-search"
            label="Cari nama, kode, atau scan barcode"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={onSearchKey}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        </div>
      </div>
      {feedback && <p role="status" aria-live="polite" className={`rounded-xl p-2 text-xs ${settings?.scan_feedback === false ? 'text-slate-600' : 'bg-emerald-50 font-semibold text-emerald-700'}`}>{feedback}</p>}
      {visible.length === 0 && <p className="rounded-xl bg-white p-4 text-sm text-slate-500 shadow-sm">Belum ada produk aktif. Tambahkan produk di tab Produk & stok.</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {visible.map(p => {
          const soldOut = p.tracks_stock && p.stock <= 0
          const promoNote = p.promo ? (p.promo.kind === 'PERCENT' ? `Promo diskon ${p.promo.value / 100}%` : 'Promo potongan') : ''
          return <div key={p.id} className="flex min-h-24 flex-col justify-between gap-2 rounded-2xl bg-white p-3 text-left shadow-sm">
            <button type="button" disabled={soldOut || busy} onClick={() => addLine(p)}
              className="flex flex-col text-left transition-colors hover:text-blue-700 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50">
              <span className="line-clamp-2 text-sm font-semibold text-slate-800">{p.name}</span>
              <span className="mt-2 flex items-end justify-between gap-2">
                <strong className="text-sm tabular-nums text-blue-700">{formatRupiah(p.price)}</strong>
                <span className="text-[11px] text-slate-500">{p.tracks_stock ? (soldOut ? 'Habis' : `Stok ${p.stock}`) : 'Jasa'}</span>
              </span>
              {(promoNote || (p.wholesale ?? []).length > 0) && <span className="mt-1 text-[11px] text-emerald-700">{promoNote}{promoNote && (p.wholesale ?? []).length > 0 ? ' · ' : ''}{(p.wholesale ?? []).length > 0 ? 'Grosir tersedia' : ''}</span>}
            </button>
            {(p.packs ?? []).length > 0 && <div className="flex flex-wrap gap-1.5">
              {p.packs.map(b => <button key={b.id} type="button" disabled={soldOut || busy} onClick={() => addLine(p, b)}
                className="rounded-full border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                Paket {b.multiplier}{b.price_override > 0 ? ` ${formatRupiah(b.price_override)}` : ''}
              </button>)}
            </div>}
          </div>
        })}
      </div>

      {held.length > 0 && <section aria-label="Keranjang tahan" className="space-y-2">
        <h2 className="text-sm font-bold text-slate-900">Keranjang tahan ({held.length})</h2>
        {held.map(h => <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3 shadow-sm">
          <span className="text-sm font-medium text-slate-800">{h.label}</span>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => restoreHeld(h)}>Lanjutkan</Button>
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => discardHeld(h)}>Hapus</Button>
          </div>
        </div>)}
      </section>}
    </section>

    <aside aria-label="Keranjang" className="space-y-4 xl:sticky xl:top-4 xl:max-h-[calc(100vh_-_2rem)] xl:self-start xl:overflow-y-auto">
      <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-bold text-slate-900">Keranjang</h2>
        {cart.length === 0 && <p className="text-sm text-slate-500">Belum ada barang. Ketuk produk atau scan barcode.</p>}
        <ul className="space-y-2">
          {cart.map(line => {
            const product = byId[line.productId]
            if (!product) return null
            const calc = pricedByKey[line.key]
            const unitLabel = line.pack ? `Paket ${line.pack.multiplier} ${product.unit}` : product.unit
            return <li key={line.key} className="rounded-xl border border-slate-100 p-3">
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0 text-sm font-medium text-slate-800">{product.name} <span className="text-xs font-normal text-slate-500">{unitLabel}</span></span>
                <button type="button" aria-label={`Hapus ${product.name}`} onClick={() => setCart(cart.filter(l => l.key !== line.key))} className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"><FiTrash2 aria-hidden /></button>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button type="button" aria-label={`Kurangi ${product.name}`} onClick={() => changePacks(line.key, -1)} className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 hover:bg-slate-50"><FiMinus aria-hidden /></button>
                  <span className="w-8 text-center text-sm font-semibold tabular-nums">{line.packs}</span>
                  <button type="button" aria-label={`Tambah ${product.name}`} onClick={() => changePacks(line.key, 1)} className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 hover:bg-slate-50"><FiPlus aria-hidden /></button>
                </div>
                <strong className="text-sm tabular-nums">{formatRupiah(calc?.gross ?? 0)}</strong>
              </div>
              {calc && <p className="mt-1 text-[11px] text-slate-500">{SOURCE_LABEL[calc.source]} · {calc.base} {product.unit} x {formatRupiah(calc.unit)}</p>}
            </li>
          })}
        </ul>

        <Select id="cashier-customer" label="Pelanggan (wajib untuk kredit)" value={customerId} onChange={e => setCustomerId(e.target.value)}>
          <option value="">Tanpa pelanggan</option>
          {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Input id="cashier-discount" label="Diskon total (Rp)" inputMode="numeric" value={discount} onChange={e => setDiscount(e.target.value)} placeholder="0" />
        <dl className="space-y-1 border-t border-slate-100 pt-3 text-sm">
          <div className="flex justify-between"><dt className="text-slate-500">Subtotal</dt><dd className="tabular-nums">{formatRupiah(subtotal)}</dd></div>
          {discountValue > 0 && <div className="flex justify-between"><dt className="text-slate-500">Diskon</dt><dd className="tabular-nums">-{formatRupiah(discountValue)}</dd></div>}
          <div className="flex justify-between text-base font-bold"><dt>Total</dt><dd className="tabular-nums">{formatRupiah(total)}</dd></div>
        </dl>
        <p className="text-[11px] text-slate-500">Harga final dihitung ulang saat transaksi disimpan.</p>
        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {!showPayment && <div className="flex gap-2">
          <Button type="button" size="lg" className="flex-1" disabled={cart.length === 0 || busy || shiftBlocked} onClick={() => { setError(''); setShowPayment(true) }}>Bayar</Button>
          <Button type="button" size="lg" variant="secondary" disabled={cart.length === 0 || busy} onClick={() => { setError(''); setHoldLabel(holdLabel ?? '') }}>Tahan</Button>
        </div>}
        {holdLabel !== null && <div className="space-y-2 rounded-xl border border-slate-200 p-3">
          <Input id="hold-label" label="Label keranjang tahan" value={holdLabel} onChange={e => setHoldLabel(e.target.value)} maxLength={80} placeholder="misalnya Meja 3" />
          <div className="flex gap-2">
            <Button type="button" variant="secondary" className="flex-1" disabled={busy} onClick={() => setHoldLabel(null)}>Batal</Button>
            <Button type="button" className="flex-1" disabled={busy} onClick={holdCart}>Simpan tahan</Button>
          </div>
        </div>}
      </div>

      {showPayment && <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-bold text-slate-900">Pembayaran</h2><FormHelp id="shop-payment" />
        {payments.map((p, i) => <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
          <Select id={`pay-method-${i}`} label="Metode" value={p.method} onChange={e => updatePayment(i, { method: e.target.value })}>
            {methodOptions.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
          </Select>
          <Input id={`pay-amount-${i}`} label="Jumlah (Rp)" inputMode="numeric" value={p.amount} onChange={e => updatePayment(i, { amount: e.target.value })} />
          {payments.length > 1 && <button type="button" aria-label="Hapus metode" onClick={() => setPayments(payments.filter((_, j) => j !== i))} className="mb-1 rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"><FiTrash2 aria-hidden /></button>}
          <button type="button" onClick={() => fillRemaining(i)} className="col-span-3 justify-self-start text-xs font-semibold text-blue-700 hover:underline">Isi sisa tagihan</button>
        </div>)}
        {payments.length < 4 && <button type="button" onClick={() => setPayments([...payments, { method: 'TRANSFER', amount: '' }])} className="text-sm font-semibold text-blue-700 hover:underline">+ Tambah metode bayar</button>}
        {creditTendered > 0 && !customerId && <p className="rounded-xl bg-amber-50 p-2 text-xs text-amber-800">Pilih pelanggan di atas untuk pembayaran kredit.</p>}
        <Input id="cashier-note" label="Catatan (opsional)" value={note} onChange={e => setNote(e.target.value)} maxLength={300} />
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between"><dt className="text-slate-500">Diterima</dt><dd className="tabular-nums">{formatRupiah(tendered)}</dd></div>
          {remaining > 0 && <div className="flex justify-between"><dt className="text-slate-500">Kurang</dt><dd className="tabular-nums text-red-700">{formatRupiah(remaining)}</dd></div>}
          {change > 0 && <div className="flex justify-between font-semibold text-emerald-700"><dt>Kembalian</dt><dd className="tabular-nums">{formatRupiah(change)}</dd></div>}
        </dl>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" className="flex-1" disabled={busy} onClick={() => setShowPayment(false)}>Kembali</Button>
          <Button type="button" className="flex-1" disabled={busy || remaining > 0} onClick={save}>{busy ? 'Menyimpan...' : 'Simpan transaksi'}</Button>
        </div>
      </div>}

      {receipt && <div className="space-y-3">
        <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-700">Transaksi tersimpan{receipt.change > 0 ? ` - kembalian ${formatRupiah(receipt.change)}` : ''}</p>
        <ShopReceipt sale={receipt} />
        <Button type="button" variant="secondary" className="w-full" onClick={() => setReceipt(null)}>Transaksi baru</Button>
      </div>}
    </aside>
    {confirmationDialog}
  </div>
}
