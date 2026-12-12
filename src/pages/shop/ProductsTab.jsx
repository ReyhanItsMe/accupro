import { useCallback, useEffect, useState } from 'react'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { formatRupiah } from '../../utils/formatters.js'
import useConfirmDialog from '../../hooks/useConfirmDialog.jsx'
import Button from '../../components/atoms/Button.jsx'
import Checkbox from '../../components/atoms/Checkbox.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import ProductExtras, { CategoryManager } from './ProductExtras.jsx'
import { newKey, todayISO, toInt } from './shopUtils.js'
import FormHelp from '../../components/molecules/FormHelp.jsx'
import Workspace from '../../components/layout/Workspace.jsx'
import { useRevealOnOpen } from '../../hooks/useRevealOnOpen.js'

const EMPTY_FORM = { id: '', name: '', price: '', unit: 'pcs', barcode: '', sku: '', tracks: false, method: 'AVERAGE' }

/** Daftar produk, form produk, dan stok masuk. Produk yang pernah terjual diarsipkan, tidak dihapus. */
export default function ProductsTab({ onChanged }) {
  const ready = isRealBackend()
  const { requestConfirmation, confirmationDialog } = useConfirmDialog()
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [detailId, setDetailId] = useState('')
  const [form, setForm] = useState(EMPTY_FORM)
  const [stock, setStock] = useState({ productId: '', qty: '', unitCost: '', method: 'CASH', date: todayISO(), key: newKey() })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const formRef = useRevealOnOpen(Boolean(form.id), form.id)

  const load = useCallback(async () => {
    if (!ready) return
    try {
      const [catalog, categoryList] = await Promise.all([callBackend('get_shop_products'), callBackend('get_shop_categories')])
      setProducts(catalog)
      setCategories(categoryList)
    } catch (e) {
      setError(e.message)
    }
  }, [ready])

  useEffect(() => { void Promise.resolve().then(load) }, [load])

  function edit(p) {
    setError('')
    setMessage('')
    setForm({ id: p.id, name: p.name, price: String(p.price), unit: p.unit, barcode: p.barcode, sku: p.sku, tracks: p.tracks_stock, method: p.method || 'AVERAGE' })
  }

  async function saveProduct(overrides = {}) {
    setError('')
    setMessage('')
    const payload = { ...form, ...overrides }
    const price = toInt(payload.price)
    if (!payload.name.trim()) return setError('Nama produk wajib diisi.')
    if (price < 1) return setError('Harga jual harus lebih dari nol.')
    setBusy(true)
    try {
      await callBackend('save_shop_product', {
        id: payload.id,
        name: payload.name,
        price,
        unit: payload.unit,
        barcode: payload.barcode,
        sku: payload.sku,
        tracks_stock: payload.tracks,
        method: payload.method,
        is_active: payload.is_active ?? true,
      })
      setMessage(payload.id ? 'Produk diperbarui.' : 'Produk baru disimpan.')
      setForm(EMPTY_FORM)
      await load()
      onChanged?.()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function setArchived(p, archived) {
    if (!await requestConfirmation({
      title: archived ? 'Arsipkan produk?' : 'Aktifkan produk lagi?',
      description: archived ? `${p.name} tidak akan muncul di kasir. Riwayat penjualannya tetap tersimpan.` : `${p.name} akan muncul lagi di kasir.`,
      confirmLabel: archived ? 'Arsipkan' : 'Aktifkan',
      danger: archived,
    })) return
    await saveProduct({
      id: p.id, name: p.name, price: String(p.price), unit: p.unit, barcode: p.barcode, sku: p.sku,
      tracks: p.tracks_stock, method: p.method, is_active: !archived,
    })
  }

  async function postStock(e) {
    e.preventDefault()
    setError('')
    setMessage('')
    const qty = toInt(stock.qty)
    const unitCost = toInt(stock.unitCost)
    if (!stock.productId) return setError('Pilih produk yang stoknya ditambah.')
    if (qty < 1 || unitCost < 1) return setError('Jumlah dan harga beli per unit harus lebih dari nol.')
    if (!await requestConfirmation({
      title: 'Simpan pembelian stok?',
      description: `${qty} unit dengan harga beli ${formatRupiah(unitCost)} per unit akan dicatat sebagai pembelian ${stock.method === 'CASH' ? 'tunai' : 'bank'}.`,
      confirmLabel: 'Simpan pembelian',
    })) return
    setBusy(true)
    try {
      const result = await callBackend('post_shop_stock_in', {
        product_id: stock.productId,
        quantity: qty,
        unit_cost: unitCost,
        transaction_date: stock.date,
        method: stock.method,
        idempotency_key: stock.key,
      })
      setMessage(`Stok masuk tersimpan. Nilai pembelian ${formatRupiah(qty * unitCost)}.`)
      setStock({ ...stock, qty: '', unitCost: '', key: newKey() })
      await load()
      onChanged?.()
      return result
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (!ready) {
    return <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Untuk mengelola produk, buka aplikasi AccuPro di Android.</p>
  }

  const trackable = products.filter(p => p.tracks_stock && p.is_active && !p.stock_in_trash)

  return <>
    <Workspace sideFirst aside={<section className="space-y-4">
      <form ref={formRef} onSubmit={e => { e.preventDefault(); void saveProduct() }} noValidate className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-bold text-slate-900">{form.id ? 'Ubah produk' : 'Produk baru'}</h2><FormHelp id="shop-product" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Input id="product-name" label="Nama produk" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} maxLength={120} />
          <Input id="product-price" label="Harga jual (Rp)" inputMode="numeric" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} />
          <Input id="product-barcode" label="Barcode (opsional)" value={form.barcode} onChange={e => setForm({ ...form, barcode: e.target.value })} autoComplete="off" spellCheck={false} />
          <Input id="product-unit" label="Satuan" value={form.unit} onChange={e => setForm({ ...form, unit: e.target.value })} maxLength={24} />
          <Input id="product-sku" label="Kode produk (opsional)" value={form.sku} onChange={e => setForm({ ...form, sku: e.target.value })} maxLength={32} placeholder="Otomatis P-0001" />
          {!form.id && <Select id="product-method" label="Cara menghitung HPP" value={form.method} onChange={e => setForm({ ...form, method: e.target.value })}>
            <option value="AVERAGE">Rata-rata biaya</option>
            <option value="FIFO">Masuk dulu, keluar dulu (FIFO)</option>
          </Select>}
        </div>
        {!form.id && <label className="flex items-center gap-2 text-sm text-slate-700">
          <Checkbox id="product-tracks" checked={form.tracks} onChange={e => setForm({ ...form, tracks: e.target.checked })} />
          Lacak stok barang ini (untuk barang fisik, bukan jasa)
        </label>}
        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{message}</p>}
        <div className="flex gap-2">
          {form.id && <Button type="button" variant="secondary" onClick={() => setForm(EMPTY_FORM)}>Batal ubah</Button>}
          <Button type="submit" disabled={busy}>{form.id ? 'Simpan perubahan' : 'Simpan produk'}</Button>
        </div>
      </form>

      <form onSubmit={postStock} noValidate className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-bold text-slate-900">Stok masuk</h2><FormHelp id="shop-stock" />
        <p className="text-xs text-slate-500">Pembelian dicatat ke persediaan dan jurnal. Pilih kas atau bank sebagai pembayaran.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select id="stock-product" label="Produk" value={stock.productId} onChange={e => setStock({ ...stock, productId: e.target.value })}>
            <option value="">Pilih produk</option>
            {trackable.map(p => <option key={p.id} value={p.id}>{p.name} (stok {p.stock})</option>)}
          </Select>
          <Select id="stock-method" label="Dibayar" value={stock.method} onChange={e => setStock({ ...stock, method: e.target.value })}>
            <option value="CASH">Tunai</option>
            <option value="BANK">Bank</option>
          </Select>
          <Input id="stock-qty" label="Jumlah unit" inputMode="numeric" value={stock.qty} onChange={e => setStock({ ...stock, qty: e.target.value })} />
          <Input id="stock-cost" label="Harga beli / unit (Rp)" inputMode="numeric" value={stock.unitCost} onChange={e => setStock({ ...stock, unitCost: e.target.value })} />
          <Input id="stock-date" type="date" label="Tanggal" value={stock.date} onChange={e => setStock({ ...stock, date: e.target.value })} />
        </div>
        <Button type="submit" disabled={busy || !stock.productId}>Simpan stok masuk</Button>
      </form>
    </section>}>
      <CategoryManager categories={categories} onChanged={load} />
    <section aria-label="Daftar produk" className="space-y-2">
      <h2 className="font-bold text-slate-900">Daftar produk</h2>
      {products.length === 0 && <p className="rounded-xl bg-white p-4 text-sm text-slate-500 shadow-sm">Belum ada produk.</p>}
      {products.map(p => <div key={p.id} className="space-y-2">
      <div className={`flex flex-col gap-2 rounded-xl bg-white p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between ${p.is_active ? '' : 'opacity-60'}`}>
        <div className="min-w-0 text-sm">
          <p className="font-semibold text-slate-800">{p.name} <span className="text-xs font-normal text-slate-500">{p.sku}</span></p>
          <p className="text-xs text-slate-500">{formatRupiah(p.price)} / {p.unit} · {p.tracks_stock ? `stok ${p.stock} · ${p.method === 'FIFO' ? 'FIFO' : 'rata-rata'}` : 'jasa'}{p.barcode ? ` · ${p.barcode}` : ''}</p>
          {p.stock_in_trash && <p className="mt-1 text-xs text-red-700">Stok produk ini ada di Sampah. Pulihkan dahulu agar bisa dijual.</p>}
          {!p.is_active && <p className="mt-1 text-xs text-slate-500">Diarsipkan</p>}
        </div>
        <div className="flex shrink-0 gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={() => edit(p)}>Ubah</Button>
          <Button type="button" size="sm" variant="secondary" aria-expanded={detailId === p.id} onClick={() => setDetailId(detailId === p.id ? '' : p.id)}>{detailId === p.id ? 'Tutup' : 'Atur'}</Button>
          <Button type="button" size="sm" variant={p.is_active ? 'ghost' : 'secondary'} onClick={() => setArchived(p, p.is_active)}>{p.is_active ? 'Arsipkan' : 'Aktifkan'}</Button>
        </div>
      </div>
      {detailId === p.id && <ProductExtras product={p} categories={categories} onChanged={load} />}
      </div>)}
    </section>
    </Workspace>
    {confirmationDialog}
  </>
}
