import { useCallback, useEffect, useState } from 'react'
import { FiTrash2 } from 'react-icons/fi'
import { callBackend } from '../../services/tauriBridge.js'
import { formatRupiah } from '../../utils/formatters.js'
import useConfirmDialog from '../../hooks/useConfirmDialog.jsx'
import Button from '../../components/atoms/Button.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import { todayISO, toInt } from './shopUtils.js'

/** Rupiah atau persen dari teks. Persen 12,5 menjadi 1250 basis poin. */
const parsePercent = (text) => Math.round(Number(String(text).replace(',', '.')) * 100)

function Section({ title, children }) {
  return <section className="space-y-3 rounded-xl border border-slate-100 p-3">
    <h3 className="text-sm font-bold text-slate-800">{title}</h3>
    {children}
  </section>
}

function Message({ error, message }) {
  return <>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-2 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="rounded-xl bg-emerald-50 p-2 text-sm text-emerald-700">{message}</p>}
  </>
}

/** Atur satu produk: kategori, barcode paket, harga grosir, dan promo. Semua aturan dicek backend. */
export default function ProductExtras({ product, categories, onChanged }) {
  const { requestConfirmation, confirmationDialog } = useConfirmDialog()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [category, setCategory] = useState(product.category_id ?? '')
  const [barcodes, setBarcodes] = useState([])
  const [pack, setPack] = useState({ barcode: '', multiplier: '6', override: '' })
  const [tiers, setTiers] = useState([])
  const [promos, setPromos] = useState([])
  const [promo, setPromo] = useState({ kind: 'PERCENT', value: '', startsOn: todayISO(), endsOn: '' })

  const loadDetails = useCallback(async () => {
    try {
      const [codes, wholesale, promotions] = await Promise.all([
        callBackend('get_shop_barcodes', { product_id: product.id }),
        callBackend('get_shop_wholesale', { product_id: product.id }),
        callBackend('get_shop_promotions', { product_id: product.id }),
      ])
      setBarcodes(codes)
      setTiers(wholesale.length ? wholesale.map(t => ({ min: String(t.min_qty), price: String(t.unit_price) })) : [{ min: '', price: '' }])
      setPromos(promotions)
    } catch (e) {
      setError(e.message)
    }
  }, [product.id])

  useEffect(() => { void Promise.resolve().then(loadDetails) }, [loadDetails])

  async function run(action, success) {
    setError('')
    setMessage('')
    setBusy(true)
    try {
      await action()
      setMessage(success)
      await loadDetails()
      onChanged?.()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  function saveCategory() {
    return run(() => callBackend('set_shop_product_category', { product_id: product.id, category_id: category }), 'Kategori produk disimpan.')
  }

  function addPack(e) {
    e.preventDefault()
    const override = toInt(pack.override)
    return run(async () => {
      await callBackend('add_shop_barcode', {
        product_id: product.id,
        barcode: pack.barcode,
        multiplier: toInt(pack.multiplier),
        price_override: override,
      })
      setPack({ barcode: '', multiplier: pack.multiplier, override: '' })
    }, 'Barcode ditambahkan.')
  }

  async function removePack(b) {
    if (!await requestConfirmation({
      title: `Hapus barcode ${b.barcode}?`,
      description: 'Barcode ini tidak bisa dipakai untuk scan lagi. Riwayat penjualan tidak berubah.',
      confirmLabel: 'Hapus barcode',
      danger: true,
    })) return
    void run(() => callBackend('delete_shop_barcode', { id: b.id }), 'Barcode dihapus.')
  }

  function saveTiers() {
    const cleaned = tiers.filter(t => t.min !== '' || t.price !== '').map(t => ({ min_qty: toInt(t.min), unit_price: toInt(t.price) }))
    return run(() => callBackend('set_shop_wholesale', { product_id: product.id, tiers: cleaned }), cleaned.length ? 'Harga grosir disimpan.' : 'Harga grosir dikosongkan.')
  }

  function savePromo(e) {
    e.preventDefault()
    const value = promo.kind === 'PERCENT' ? parsePercent(promo.value) : toInt(promo.value)
    return run(async () => {
      await callBackend('save_shop_promotion', {
        product_id: product.id,
        kind: promo.kind,
        value,
        starts_on: promo.startsOn,
        ends_on: promo.endsOn,
      })
      setPromo({ ...promo, value: '', endsOn: '' })
    }, 'Promo disimpan.')
  }

  return <div className="space-y-3 rounded-2xl bg-slate-50 p-3">
    <Message error={error} message={message} />

    <Section title="Kategori">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <Select id={`cat-${product.id}`} label="Kategori produk" value={category} onChange={e => setCategory(e.target.value)}>
            <option value="">Tanpa kategori</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
        <Button type="button" size="sm" disabled={busy || category === (product.category_id ?? '')} onClick={saveCategory}>Simpan kategori</Button>
      </div>
    </Section>

    <Section title="Barcode paket">
      <p className="text-xs text-slate-500">Paket berisi beberapa satuan dasar. Harga paket (opsional) harus habis dibagi isi paket.</p>
      {barcodes.length === 0 && <p className="text-xs text-slate-500">Belum ada barcode tambahan.</p>}
      <ul className="space-y-1">
        {barcodes.map(b => <li key={b.id} className="flex items-center justify-between gap-2 text-sm">
          <span className="min-w-0 truncate"><span className="font-mono text-xs">{b.barcode}</span> · isi {b.multiplier}{b.price_override > 0 ? ` · ${formatRupiah(b.price_override)}` : ''}</span>
          <button type="button" aria-label={`Hapus barcode ${b.barcode}`} onClick={() => removePack(b)} className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"><FiTrash2 aria-hidden /></button>
        </li>)}
      </ul>
      <form onSubmit={addPack} noValidate className="grid gap-2 sm:grid-cols-2">
        <Input id={`pack-code-${product.id}`} label="Barcode paket" value={pack.barcode} onChange={e => setPack({ ...pack, barcode: e.target.value })} autoComplete="off" spellCheck={false} />
        <Input id={`pack-mult-${product.id}`} label="Isi per paket" inputMode="numeric" value={pack.multiplier} onChange={e => setPack({ ...pack, multiplier: e.target.value })} />
        <Input id={`pack-price-${product.id}`} label="Harga paket (Rp, opsional)" inputMode="numeric" value={pack.override} onChange={e => setPack({ ...pack, override: e.target.value })} />
        <div className="flex items-end"><Button type="submit" size="sm" disabled={busy}>Tambah barcode</Button></div>
      </form>
    </Section>

    <Section title="Harga grosir (maksimal 3 tier)">
      <p className="text-xs text-slate-500">Dihitung dari total satuan produk ini di keranjang. Harga grosir harus lebih murah dari harga normal.</p>
      {tiers.map((t, i) => <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
        <Input id={`tier-min-${product.id}-${i}`} label={`Minimal ${i + 1}`} inputMode="numeric" value={t.min} onChange={e => setTiers(tiers.map((x, j) => j === i ? { ...x, min: e.target.value } : x))} />
        <Input id={`tier-price-${product.id}-${i}`} label="Harga per satuan (Rp)" inputMode="numeric" value={t.price} onChange={e => setTiers(tiers.map((x, j) => j === i ? { ...x, price: e.target.value } : x))} />
        <button type="button" aria-label={`Hapus tier ${i + 1}`} onClick={() => setTiers(tiers.filter((_, j) => j !== i))} className="mb-1 rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"><FiTrash2 aria-hidden /></button>
      </div>)}
      <div className="flex flex-wrap gap-2">
        {tiers.length < 3 && <Button type="button" size="sm" variant="secondary" onClick={() => setTiers([...tiers, { min: '', price: '' }])}>Tambah tier</Button>}
        <Button type="button" size="sm" disabled={busy} onClick={saveTiers}>Simpan grosir</Button>
      </div>
    </Section>

    <Section title="Promo">
      <p className="text-xs text-slate-500">Promo tidak boleh tumpang tindih dengan promo lain pada produk ini. Promo mengalahkan grosir.</p>
      {promos.length === 0 && <p className="text-xs text-slate-500">Belum ada promo.</p>}
      <ul className="space-y-2">
        {promos.map(p => <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-2 text-sm">
          <span>{p.kind === 'PERCENT' ? `Diskon ${p.value / 100}%` : `Potongan ${formatRupiah(p.value)}/satuan`} · {p.starts_on} s.d. {p.ends_on || 'tanpa batas'}</span>
          <Button type="button" size="sm" variant={p.is_active ? 'ghost' : 'secondary'} disabled={busy}
            onClick={() => run(() => callBackend('set_shop_promotion_active', { id: p.id, is_active: !p.is_active }), p.is_active ? 'Promo dinonaktifkan.' : 'Promo diaktifkan.')}>
            {p.is_active ? 'Nonaktifkan' : 'Aktifkan'}
          </Button>
        </li>)}
      </ul>
      <form onSubmit={savePromo} noValidate className="grid gap-2 sm:grid-cols-2">
        <Select id={`promo-kind-${product.id}`} label="Jenis promo" value={promo.kind} onChange={e => setPromo({ ...promo, kind: e.target.value })}>
          <option value="PERCENT">Diskon persen</option>
          <option value="AMOUNT">Potongan per satuan</option>
        </Select>
        <Input id={`promo-value-${product.id}`} label={promo.kind === 'PERCENT' ? 'Diskon (%)' : 'Potongan (Rp)'} inputMode="decimal" value={promo.value} onChange={e => setPromo({ ...promo, value: e.target.value })} />
        <Input id={`promo-start-${product.id}`} type="date" label="Mulai" value={promo.startsOn} onChange={e => setPromo({ ...promo, startsOn: e.target.value })} />
        <Input id={`promo-end-${product.id}`} type="date" label="Sampai (opsional)" value={promo.endsOn} onChange={e => setPromo({ ...promo, endsOn: e.target.value })} />
        <div className="sm:col-span-2"><Button type="submit" size="sm" disabled={busy}>Simpan promo</Button></div>
      </form>
    </Section>
    {confirmationDialog}
  </div>
}

/** Daftar kategori produk: tambah, ubah nama, dan hapus (hanya bila tidak dipakai produk). */
export function CategoryManager({ categories, onChanged }) {
  const { requestConfirmation, confirmationDialog } = useConfirmDialog()
  const [name, setName] = useState('')
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function run(action, success) {
    setError('')
    setMessage('')
    try {
      await action()
      setMessage(success)
      onChanged?.()
    } catch (e) {
      setError(e.message)
    }
  }

  async function remove(c) {
    if (!await requestConfirmation({
      title: `Hapus kategori ${c.name}?`,
      description: 'Kategori yang masih dipakai produk tidak bisa dihapus.',
      confirmLabel: 'Hapus kategori',
      danger: true,
    })) return
    void run(() => callBackend('delete_shop_category', { id: c.id }), 'Kategori dihapus.')
  }

  return <section aria-label="Kategori produk" className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
    <h2 className="font-bold text-slate-900">Kategori</h2>
    <Message error={error} message={message} />
    <ul className="space-y-2">
      {categories.length === 0 && <li className="text-sm text-slate-500">Belum ada kategori.</li>}
      {categories.map(c => <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
        {editing?.id === c.id ? <>
          <Input id={`cat-edit-${c.id}`} label="Nama kategori" value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} maxLength={80} />
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={() => setEditing(null)}>Batal</Button>
            <Button type="button" size="sm" onClick={() => run(() => callBackend('save_shop_category', { id: c.id, name: editing.name }), 'Nama kategori diubah.').then(() => setEditing(null))}>Simpan</Button>
          </div>
        </> : <>
          <span>{c.name} <span className="text-xs text-slate-500">({c.products} produk)</span></span>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={() => setEditing({ id: c.id, name: c.name })}>Ubah</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => remove(c)}>Hapus</Button>
          </div>
        </>}
      </li>)}
    </ul>
    <form onSubmit={e => { e.preventDefault(); void run(async () => { await callBackend('save_shop_category', { name }); setName('') }, 'Kategori ditambahkan.') }} noValidate className="flex flex-wrap items-end gap-2">
      <div className="min-w-0 flex-1"><Input id="category-new" label="Kategori baru" value={name} onChange={e => setName(e.target.value)} maxLength={80} /></div>
      <Button type="submit" size="sm" disabled={name.trim().length < 1}>Tambah kategori</Button>
    </form>
    {confirmationDialog}
  </section>
}
