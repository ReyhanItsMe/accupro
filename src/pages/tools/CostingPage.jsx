import Workspace from '../../components/layout/Workspace.jsx'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { isRealBackend } from '../../services/tauriBridge.js'
import {
  HISTORY_LIMIT, deleteIngredient, deleteProduct, loadCosting, newId, savePhoto, saveIngredient, saveProduct,
} from '../../services/costingService.js'
import {
  MARGIN_MODES, MAX_LINES, ROUND_STEPS, lineBreakdown, num, priceImpact, productsUsing, summarize, validateIngredient, validateProduct,
} from '../../utils/costing.js'
import { unitOptionGroups } from '../../components/atoms/unitOptionGroups.jsx'
import {
  UNITS, compatibleUnits, formatQty, formatUnitPrice, hasDensity, priceTable, resolveUnit, unitCode, unitLabel,
} from '../../utils/units.js'
import { imageToDataUrl } from '../../utils/productPhoto.js'
import { formatRupiah } from '../../utils/formatters.js'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import Button from '../../components/atoms/Button.jsx'
import FilePicker from '../../components/atoms/FilePicker.jsx'
import useConfirmDialog from '../../hooks/useConfirmDialog.jsx'
import FormHelp from '../../components/molecules/FormHelp.jsx'

const EMPTY_INGREDIENT = { name: '', unit: '', price: '', density: '' }
const ROUND_LABELS = {
  1: 'Tanpa pembulatan',
  100: 'Naik ke Rp 100 terdekat',
  500: 'Naik ke Rp 500 terdekat',
  1000: 'Naik ke Rp 1.000 terdekat',
}
const today = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
const errorText = error => error?.message ?? 'Permintaan belum berhasil. Coba lagi.'
const familyOf = text => resolveUnit(text)?.family ?? ''
const needsDensity = text => ['mass', 'volume'].includes(familyOf(text))
const densityFor = (text, unitText) => (needsDensity(unitText) && hasDensity(text) ? num(text) : null)

/** Perhitungan satu baris resep, ditulis langkah demi langkah. */
function LineMath({ line, ingredient }) {
  const row = lineBreakdown(line, ingredient)
  if (!row || !(row.qty > 0)) return null
  const shown = unitLabel(row.unit) || 'satuan'
  const purchase = unitLabel(row.purchaseUnit) || 'satuan'
  if (row.purchaseQty === null) {
    return <p className="text-xs text-amber-800">Satuan {shown} tidak cocok dengan {purchase}. Pilih satuan yang sejenis, atau isi berat jenis bahan.</p>
  }
  return <div className="rounded-lg bg-slate-50 p-2 text-xs text-slate-700">
    {!row.sameUnit && <p>{formatQty(row.qty)} {shown} = {formatQty(row.purchaseQty)} {purchase}</p>}
    <p>Hitung: {formatQty(row.purchaseQty)} {purchase} × {formatUnitPrice(row.price)} = {formatRupiah(row.cost)}</p>
  </div>
}

/** Harga per satuan lain dari satu harga bahan, dengan rumus pembagiannya. */
function PriceGuide({ ingredient }) {
  const family = familyOf(ingredient.unit)
  if (!family || family === 'custom' || family === 'count') return null
  const unit = unitLabel(ingredient.unit)
  const rows = priceTable(num(ingredient.price), 1, ingredient.unit, ingredient.density)
  return <div className="space-y-1 rounded-lg bg-slate-50 p-2">
    {rows.map(row => <p key={row.code} className="text-xs text-slate-700">
      <span className="font-semibold">{formatUnitPrice(row.perUnit)} per {row.short}</span>
      <span className="text-slate-500"> : 1 {unit} = {formatQty(row.rate)} {row.short}. {formatRupiah(num(ingredient.price))} ÷ {formatQty(row.amount)} {row.short}</span>
    </p>)}
    {!hasDensity(ingredient.density) && <p className="text-xs text-slate-500">
      Isi berat jenis di Ubah harga untuk melihat harga per {family === 'mass' ? 'ml dan liter' : 'gram dan kg'}.
    </p>}
  </div>
}

function emptyProduct() {
  return {
    id: '', name: '', yield: '1', extraCost: '0', lines: [{ ingredientId: '', qty: '', unit: '' }],
    mode: 'nominal', value: '0', roundTo: 100, photo: null, photoChanged: false,
  }
}

function draftFrom(product, photo) {
  return {
    ...product,
    yield: String(product.yield),
    extraCost: String(product.extraCost),
    value: String(product.value),
    lines: product.lines.map(line => ({ ingredientId: line.ingredientId, qty: String(line.qty), unit: line.unit ?? '' })),
    photo: photo ?? null,
    photoChanged: false,
  }
}

function Stat({ label, value }) {
  return <div className="min-w-0"><p className="text-xs text-slate-600">{label}</p><p className="font-bold text-slate-900">{value}</p></div>
}

export default function CostingPage() {
  const ready = isRealBackend()
  const [data, setData] = useState({ ingredients: [], products: [], photos: {} })
  const [ingredientForm, setIngredientForm] = useState(EMPTY_INGREDIENT)
  const [priceEdit, setPriceEdit] = useState(null)
  const [draft, setDraft] = useState(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { requestConfirmation, confirmationDialog } = useConfirmDialog()

  const ingredientMap = useMemo(() => Object.fromEntries(data.ingredients.map(item => [item.id, item])), [data.ingredients])

  const load = useCallback(async () => {
    if (!ready) return
    try {
      setData(await loadCosting())
    } catch (loadError) {
      setError(errorText(loadError))
    }
  }, [ready])

  useEffect(() => { void Promise.resolve().then(load) }, [load])

  async function run(action, success) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await action()
      await load()
      if (success) setMessage(success)
    } catch (actionError) {
      setError(errorText(actionError))
    } finally {
      setBusy(false)
    }
  }

  function addIngredient(event) {
    event.preventDefault()
    const errors = validateIngredient({ ...ingredientForm, density: needsDensity(ingredientForm.unit) ? ingredientForm.density : '' })
    if (errors.length) return setError(errors[0])
    return run(async () => {
      await saveIngredient({
        id: newId(), name: ingredientForm.name.trim(), unit: unitCode(ingredientForm.unit),
        price: num(ingredientForm.price), density: densityFor(ingredientForm.density, ingredientForm.unit), updatedAt: today(), history: [],
      })
      setIngredientForm(EMPTY_INGREDIENT)
    }, 'Bahan disimpan.')
  }

  const impact = priceEdit ? priceImpact(priceEdit.id, priceEdit.price, data.products, ingredientMap) : []

  function savePrice() {
    const ingredient = ingredientMap[priceEdit.id]
    const errors = validateIngredient({ name: ingredient.name, price: priceEdit.price, density: needsDensity(ingredient.unit) ? priceEdit.density : '' })
    if (errors.length) return setError(errors[0])
    const nextPrice = num(priceEdit.price)
    const previous = ingredient.history ?? []
    const history = nextPrice === num(ingredient.price)
      ? previous
      : [{ price: num(ingredient.price), at: today() }, ...previous].slice(0, HISTORY_LIMIT)
    return run(async () => {
      await saveIngredient({ ...ingredient, price: nextPrice, density: densityFor(priceEdit.density, ingredient.unit), updatedAt: today(), history })
      setPriceEdit(null)
    }, 'Harga bahan diperbarui. HPP produk ikut dihitung ulang.')
  }

  async function removeIngredient(ingredient) {
    const used = productsUsing(ingredient.id, data.products).length
    if (used) return setError(`Bahan ini dipakai di ${used} produk. Hapus dulu dari resepnya.`)
    const confirmed = await requestConfirmation({
      title: `Hapus bahan ${ingredient.name}?`,
      description: 'Bahan ini akan dihapus dari daftar.',
      confirmLabel: 'Ya, hapus',
      danger: true,
    })
    if (!confirmed) return undefined
    return run(() => deleteIngredient(ingredient.id), 'Bahan dihapus.')
  }

  function saveDraft() {
    const errors = validateProduct(draft, ingredientMap)
    if (errors.length) return setError(errors[0])
    const id = draft.id || newId()
    const record = {
      id,
      name: draft.name.trim(),
      yield: Math.floor(num(draft.yield)),
      extraCost: Math.round(num(draft.extraCost)),
      lines: draft.lines.map(line => ({ ingredientId: line.ingredientId, qty: num(line.qty), unit: line.unit || '' })),
      mode: draft.mode,
      value: num(draft.value),
      roundTo: Number(draft.roundTo),
      updatedAt: today(),
    }
    return run(async () => {
      await saveProduct(record)
      if (draft.photoChanged) await savePhoto(id, draft.photo ?? '')
      setDraft(null)
    }, 'Produk disimpan.')
  }

  async function removeProduct() {
    const confirmed = await requestConfirmation({
      title: `Hapus produk ${draft.name || 'ini'}?`,
      description: 'Resep dan foto produk ini akan dihapus.',
      confirmLabel: 'Ya, hapus',
      danger: true,
    })
    if (!confirmed) return undefined
    return run(async () => {
      await deleteProduct(draft.id)
      setDraft(null)
    }, 'Produk dihapus.')
  }

  async function pickPhoto(file) {
    if (!file) return
    setError('')
    try {
      const photo = await imageToDataUrl(file)
      setDraft(current => ({ ...current, photo, photoChanged: true }))
    } catch (photoError) {
      setError(errorText(photoError))
    }
  }

  const setLine = (index, patch) => setDraft(current => ({
    ...current,
    lines: current.lines.map((line, i) => (i === index ? { ...line, ...patch } : line)),
  }))
  const addLine = () => setDraft(current => (current.lines.length >= MAX_LINES
    ? current
    : { ...current, lines: [...current.lines, { ingredientId: '', qty: '', unit: '' }] }))
  const removeLine = index => setDraft(current => ({ ...current, lines: current.lines.filter((_, i) => i !== index) }))

  const preview = draft ? summarize(draft, ingredientMap) : null

  return <div className="space-y-5">
    <PageHeader eyebrow="Kalkulator" title="Pembagian Keuntungan"
      subtitle="Hitung HPP per porsi dari bahan, lalu tentukan harga jual dan keuntungan. Kenaikan harga bahan langsung memengaruhi semua produk yang memakainya." />

    {!ready && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Untuk memakai Pembagian Keuntungan, buka aplikasi AccuPro di Android.</p>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{message}</p>}

    <Workspace aside={<>
    <section className="space-y-3">
      <h2 className="font-bold">Bahan</h2>
      <form noValidate onSubmit={addIngredient} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-700">Bahan baru</h3><FormHelp id="costing-material" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Input id="costing-ing-name" label="Nama bahan" value={ingredientForm.name} placeholder="Contoh: Susu cair"
            onChange={event => setIngredientForm(form => ({ ...form, name: event.target.value }))} />
          <Select id="costing-ing-unit" label="Satuan beli" value={ingredientForm.unit}
            onChange={event => setIngredientForm(form => ({ ...form, unit: event.target.value }))}>
            <option value="">Pilih satuan</option>
            {unitOptionGroups(UNITS)}
          </Select>
          <Input id="costing-ing-price" label={`Harga per ${unitLabel(ingredientForm.unit) || 'satuan'} (Rp)`} type="number" min="0"
            value={ingredientForm.price} placeholder="0"
            onChange={event => setIngredientForm(form => ({ ...form, price: event.target.value }))} />
          {needsDensity(ingredientForm.unit) && <Input id="costing-ing-density" label="Berat jenis (gram per ml), opsional" type="number" min="0" step="any"
            hint="Isi kalau bahan ini juga dipakai dengan satuan lain, misal susu: resep pakai gram, harga per liter. Air = 1."
            value={ingredientForm.density} placeholder="Contoh: 1,03"
            onChange={event => setIngredientForm(form => ({ ...form, density: event.target.value }))} />}
        </div>
        <Button type="submit" disabled={!ready || busy}>Tambah bahan</Button>
      </form>

      {data.ingredients.length === 0 && <p className="text-sm text-slate-500">Belum ada bahan.</p>}
      {data.ingredients.map(ingredient => {
        const unit = unitLabel(ingredient.unit) || 'satuan'
        const used = productsUsing(ingredient.id, data.products).length
        return <div key={ingredient.id} className="rounded-xl bg-white p-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-semibold">{ingredient.name}</p>
              <p className="text-xs text-slate-600">{formatRupiah(ingredient.price)} per {unit} - dipakai di {used} produk</p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" disabled={busy}
                onClick={() => setPriceEdit({ id: ingredient.id, price: String(ingredient.price), density: ingredient.density ? String(ingredient.density) : '' })}>Ubah harga</Button>
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => removeIngredient(ingredient)}>Hapus</Button>
            </div>
          </div>
          <div className="mt-2"><PriceGuide ingredient={ingredient} /></div>
          {priceEdit?.id === ingredient.id && <div className="mt-3 space-y-3 rounded-xl bg-slate-50 p-3">
            <Input id="costing-new-price" label={`Harga baru per ${unit} (Rp)`} type="number" min="0" value={priceEdit.price}
              onChange={event => setPriceEdit(edit => ({ ...edit, price: event.target.value }))} />
            {needsDensity(ingredient.unit) && <Input id="costing-new-density" label="Berat jenis (gram per ml), opsional" type="number" min="0" step="any"
              hint="Hanya untuk resep yang memakai satuan lain. Air = 1." value={priceEdit.density}
              onChange={event => setPriceEdit(edit => ({ ...edit, density: event.target.value }))} />}
            {impact.length > 0
              ? <div className="space-y-1">
                <p className="text-sm font-semibold">Dampak ke produk</p>
                {impact.map(item => <p key={item.id} className="text-xs text-slate-700">
                  {item.name}: HPP {formatRupiah(item.hppBefore)} menjadi {formatRupiah(item.hppAfter)}, harga jual {formatRupiah(item.priceBefore)} menjadi {formatRupiah(item.priceAfter)}, laba {formatRupiah(item.profitBefore)} menjadi {formatRupiah(item.profitAfter)}
                </p>)}
              </div>
              : <p className="text-xs text-slate-500">Belum ada produk yang memakai bahan ini.</p>}
            <div className="flex gap-2">
              <Button disabled={busy} onClick={savePrice}>Simpan harga</Button>
              <Button variant="ghost" onClick={() => setPriceEdit(null)}>Batal</Button>
            </div>
          </div>}
        </div>
      })}
    </section>
    </>}>
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold">Produk</h2>
        <Button disabled={!ready || busy} onClick={() => { setDraft(emptyProduct()); setMessage(''); setError('') }}>Produk baru</Button>
      </div>
      {data.products.length === 0 && <p className="text-sm text-slate-500">Belum ada produk. Tambahkan bahan dulu, lalu buat produk dari bahan itu.</p>}
      {data.products.map(product => {
        const summary = summarize(product, ingredientMap)
        const photo = data.photos[product.id]
        return <button type="button" key={product.id} onClick={() => { setDraft(draftFrom(product, photo)); setMessage(''); setError('') }}
          className="flex w-full cursor-pointer items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-sm">
          {photo
            ? <img src={photo} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
            : <div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-slate-100 text-center text-[0.65rem] text-slate-500">Tanpa foto</div>}
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{product.name}</p>
            <p className="text-xs text-slate-600">HPP {formatRupiah(summary.hpp)} - jual {formatRupiah(summary.price)} - laba {formatRupiah(summary.profit)} ({summary.marginPct}%)</p>
          </div>
        </button>
      })}
    </section>
    {draft && <section className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="font-bold">{draft.id ? 'Ubah produk' : 'Produk baru'}</h2><FormHelp id="costing-product" />
      <form noValidate onSubmit={event => { event.preventDefault(); void saveDraft() }} className="space-y-4">
        <Input id="costing-prod-name" label="Nama produk" value={draft.name} placeholder="Contoh: Brownies cokelat"
          onChange={event => setDraft(current => ({ ...current, name: event.target.value }))} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Input id="costing-yield" label="Jumlah porsi per resep" type="number" min="0" step="1" value={draft.yield}
            onChange={event => setDraft(current => ({ ...current, yield: event.target.value }))} />
          <Input id="costing-extra" label="Biaya lain per resep (Rp)" hint="Kemasan, listrik, dan lainnya" type="number" min="0" value={draft.extraCost}
            onChange={event => setDraft(current => ({ ...current, extraCost: event.target.value }))} />
        </div>

        <div className="space-y-2">
          <p className="text-sm font-semibold text-slate-700">Bahan per resep</p>
          {draft.lines.map((line, index) => {
            const ingredient = ingredientMap[line.ingredientId]
            const ownUnit = unitLabel(ingredient?.unit)
            const shownUnit = unitLabel(line.unit) || ownUnit
            return <div key={index} className="space-y-2">
              <div className="grid gap-2 sm:grid-cols-[1fr_7rem_10rem_auto] sm:items-end">
                <Select id={`costing-line-${index}`} label="Bahan" value={line.ingredientId}
                  onChange={event => setLine(index, { ingredientId: event.target.value, unit: '' })}>
                  <option value="">Pilih bahan</option>
                  {data.ingredients.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </Select>
                <Input id={`costing-qty-${index}`} label={shownUnit ? `Jumlah (${shownUnit})` : 'Jumlah'} type="number" min="0" step="any"
                  value={line.qty} onChange={event => setLine(index, { qty: event.target.value })} />
                <Select id={`costing-lineunit-${index}`} label="Satuan resep" value={line.unit ?? ''} disabled={!ingredient}
                  onChange={event => setLine(index, { unit: event.target.value })}>
                  <option value="">{ownUnit ? `Sama dengan bahan (${ownUnit})` : 'Sama dengan bahan'}</option>
                  {unitOptionGroups(ingredient ? compatibleUnits(ingredient.unit, ingredient.density) : [])}
                </Select>
                <Button variant="ghost" size="sm" disabled={draft.lines.length === 1} onClick={() => removeLine(index)}>Hapus</Button>
              </div>
              <LineMath line={line} ingredient={ingredient} />
            </div>
          })}
          <Button variant="secondary" size="sm" disabled={draft.lines.length >= MAX_LINES || data.ingredients.length === 0} onClick={addLine}>Tambah bahan</Button>
          {data.ingredients.length === 0 && <p className="text-xs text-slate-500">Tambahkan bahan di atas dulu.</p>}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Select id="costing-mode" label="Cara menentukan keuntungan" value={draft.mode}
            onChange={event => setDraft(current => ({ ...current, mode: event.target.value }))}>
            {Object.entries(MARGIN_MODES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
          <Input id="costing-value" type="number" min="0"
            label={draft.mode === 'percent' ? 'Persen (%)' : draft.mode === 'fixed' ? 'Harga jual (Rp)' : 'Keuntungan (Rp)'}
            value={draft.value} onChange={event => setDraft(current => ({ ...current, value: event.target.value }))} />
          <Select id="costing-round" label="Pembulatan harga jual" value={String(draft.roundTo)}
            onChange={event => setDraft(current => ({ ...current, roundTo: Number(event.target.value) }))}>
            {ROUND_STEPS.map(step => <option key={step} value={String(step)}>{ROUND_LABELS[step]}</option>)}
          </Select>
        </div>

        {preview && <div className="grid grid-cols-2 gap-3 rounded-xl bg-blue-50 p-3 sm:grid-cols-4">
          <Stat label="Total bahan per resep" value={formatRupiah(preview.batchCost)} />
          <Stat label="HPP per porsi" value={formatRupiah(preview.hpp)} />
          <Stat label="Harga jual" value={formatRupiah(preview.price)} />
          <Stat label="Laba per porsi" value={`${formatRupiah(preview.profit)} (${preview.marginPct}%)`} />
        </div>}

        <div className="space-y-2">
          <p className="text-sm font-semibold text-slate-700">Foto produk</p>
          {draft.photo
            ? <img src={draft.photo} alt={`Foto ${draft.name || 'produk'}`} className="h-40 w-40 rounded-xl object-cover" />
            : <p className="text-xs text-slate-500">Belum ada foto.</p>}
          <div className="flex flex-wrap gap-2">
            <FilePicker label={draft.photo ? 'Ganti foto' : 'Pilih foto'} accept="image/*" disabled={busy} onChange={pickPhoto} />
            {draft.photo && <Button variant="ghost" size="sm" onClick={() => setDraft(current => ({ ...current, photo: null, photoChanged: true }))}>Hapus foto</Button>}
          </div>
          <p className="text-xs text-slate-500">Foto diperkecil otomatis agar hemat ruang.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy || !ready}>Simpan produk</Button>
          {draft.id && <Button variant="danger" disabled={busy} onClick={removeProduct}>Hapus produk</Button>}
          <Button variant="ghost" onClick={() => setDraft(null)}>Tutup</Button>
        </div>
      </form>
    </section>}
    </Workspace>
    {confirmationDialog}
  </div>
}
