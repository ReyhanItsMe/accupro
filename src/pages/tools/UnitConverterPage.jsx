/** Konversi satuan berat, volume, dan hitungan, serta harga per satuan. Hanya hitung di perangkat, tanpa backend. */
import { useState } from 'react'
import Workspace from '../../components/layout/Workspace.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import { unitOptionGroups } from '../../components/atoms/unitOptionGroups.jsx'
import { num } from '../../utils/costing.js'
import { formatRupiah } from '../../utils/formatters.js'
import {
  UNITS, canConvert, compatibleUnits, convert, formatQty, formatUnitPrice, priceTable, resolveUnit,
} from '../../utils/units.js'
import FormHelp from '../../components/molecules/FormHelp.jsx'

const DENSITY_HINT = 'Gram per ml. Air = 1, susu sekitar 1,03, minyak sekitar 0,92. Perkiraan saja, cek kemasan bila perlu.'
const MODES = {
  convert: 'Ubah jumlah ke satuan lain',
  price: 'Hitung harga per satuan',
}

const familyOf = text => resolveUnit(text)?.family ?? ''
const isMeasure = text => ['mass', 'volume'].includes(familyOf(text))

function ConvertResult({ amount, from, to, density }) {
  const a = resolveUnit(from)
  const b = resolveUnit(to)
  const v = num(amount)
  if (!canConvert(from, to, density)) {
    const crossing = isMeasure(from) && isMeasure(to) && familyOf(from) !== familyOf(to)
    return <div className="rounded-xl bg-slate-900 p-4 text-sm text-white">
      {crossing
        ? 'Isi berat jenis dulu untuk mengubah berat ke volume atau sebaliknya.'
        : `Satuan ${a.short} tidak bisa diubah ke ${b.short}. Satuan hitungan hanya bisa diubah ke satuan yang sama.`}
    </div>
  }
  const rate = convert(1, from, to, density)
  const result = convert(v, from, to, density)
  const others = compatibleUnits(from, density)
  return <div className="space-y-4">
    <div className="rounded-xl bg-slate-900 p-4 text-white">
      <p className="text-xs text-slate-300">Hasil</p>
      <p className="mt-1 break-words text-2xl font-bold tabular-nums">{formatQty(result)} {b.short}</p>
      <p className="mt-2 text-xs text-slate-300">1 {a.short} = {formatQty(rate)} {b.short}</p>
      <p className="text-xs text-slate-300">Hitung: {formatQty(v)} {a.short} × {formatQty(rate)} = {formatQty(result)} {b.short}</p>
    </div>
    {others.length > 0 && <div className="space-y-2">
      <p className="text-sm font-semibold text-slate-700">Setara dengan {formatQty(v)} {a.short}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {others.map(unit => <div key={unit.code} className="rounded-xl bg-slate-50 p-2">
          <p className="text-xs text-slate-500">{unit.name}</p>
          <p className="font-semibold tabular-nums text-slate-900">{formatQty(convert(v, from, unit.code, density))} {unit.short}</p>
        </div>)}
      </div>
    </div>}
  </div>
}

function PriceResult({ price, qty, from, to, density }) {
  const p = num(price)
  const q = num(qty)
  const a = resolveUnit(from)
  const b = resolveUnit(to)
  if (!(p > 0) || !(q > 0)) return <p className="text-sm text-slate-600">Isi harga dan jumlah dulu.</p>
  if (!canConvert(from, to, density)) {
    return <div className="rounded-xl bg-slate-900 p-4 text-sm text-white">
      {isMeasure(from) && isMeasure(to)
        ? 'Isi berat jenis dulu untuk menghitung harga antara berat dan volume.'
        : `Satuan ${a.short} tidak bisa diubah ke ${b.short}.`}
    </div>
  }
  const amountTo = convert(q, from, to, density)
  const perUnit = p / amountTo
  const rows = priceTable(p, q, from, density, compatibleUnits(from, density).map(unit => unit.code))
  return <div className="space-y-4">
    <div className="rounded-xl bg-slate-900 p-4 text-white">
      <p className="text-xs text-slate-300">Harga per {b.short}</p>
      <p className="mt-1 break-words text-2xl font-bold tabular-nums">{formatUnitPrice(perUnit)} per {b.short}</p>
      <p className="mt-2 text-xs text-slate-300">Hitung: {formatRupiah(p)} ÷ {formatQty(amountTo)} {b.short} = {formatUnitPrice(perUnit)} per {b.short}</p>
    </div>
    {rows.length > 0 && <div className="space-y-2">
      <p className="text-sm font-semibold text-slate-700">Harga per satuan lain</p>
      <div className="space-y-2">
        {rows.map(row => <div key={row.code} className="rounded-xl bg-slate-50 p-3">
          <p className="font-semibold tabular-nums text-slate-900">{formatUnitPrice(row.perUnit)} per {row.short}</p>
          <p className="text-xs text-slate-600">1 {a.short} = {formatQty(row.rate)} {row.short}. Hitung: {formatRupiah(p)} ÷ {formatQty(row.amount)} {row.short}</p>
        </div>)}
      </div>
    </div>}
  </div>
}

export default function UnitConverterPage() {
  const [mode, setMode] = useState('convert')
  const [amount, setAmount] = useState('1')
  const [from, setFrom] = useState('kg')
  const [to, setTo] = useState('g')
  const [density, setDensity] = useState('1')
  const [price, setPrice] = useState('')
  const [priceQty, setPriceQty] = useState('1')
  const [priceFrom, setPriceFrom] = useState('kg')
  const [priceTo, setPriceTo] = useState('g')

  const densityNeeded = isMeasure(mode === 'convert' ? from : priceFrom) || isMeasure(mode === 'convert' ? to : priceTo)
  const densityField = densityNeeded && <Input id="unit-density" label="Berat jenis (gram per ml)" type="number" min="0" step="any"
    hint={DENSITY_HINT} value={density} onChange={event => setDensity(event.target.value)} />

  return <div className="space-y-5">
    <PageHeader eyebrow="Kalkulator" title="Konversi Satuan"
      subtitle="Ubah berat, volume, dan jumlah hitungan. Hitung juga harga per gram, ons, kilogram, atau liter." />

    <Workspace aside={mode === 'convert' ? <ConvertResult amount={amount} from={from} to={to} density={density} /> : <PriceResult price={price} qty={priceQty} from={priceFrom} to={priceTo} density={density} />}>
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <FormHelp id="unit-converter" /><Select id="unit-mode" label="Mode" value={mode} onChange={event => setMode(event.target.value)}>
        {Object.entries(MODES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </Select>

      {mode === 'convert' ? <>
        <div className="grid gap-3 sm:grid-cols-3">
          <Input id="unit-amount" label="Jumlah" type="number" min="0" step="any" value={amount}
            onChange={event => setAmount(event.target.value)} />
          <Select id="unit-from" label="Dari satuan" value={from} onChange={event => setFrom(event.target.value)}>
            {unitOptionGroups(UNITS)}
          </Select>
          <Select id="unit-to" label="Ke satuan" value={to} onChange={event => setTo(event.target.value)}>
            {unitOptionGroups(UNITS)}
          </Select>
        </div>
        {densityField}
      </> : <>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input id="unit-price" label="Harga total (Rp)" type="number" min="0" step="any" value={price} placeholder="Contoh: 85000"
            onChange={event => setPrice(event.target.value)} />
          <Input id="unit-price-qty" label="Jumlah yang dibeli" type="number" min="0" step="any" value={priceQty}
            onChange={event => setPriceQty(event.target.value)} />
          <Select id="unit-price-from" label="Satuan jumlah" value={priceFrom} onChange={event => setPriceFrom(event.target.value)}>
            {unitOptionGroups(UNITS)}
          </Select>
          <Select id="unit-price-to" label="Harga dihitung per" value={priceTo} onChange={event => setPriceTo(event.target.value)}>
            {unitOptionGroups(UNITS)}
          </Select>
        </div>
        {densityField}
      </>}
    </section>
    </Workspace>
  </div>
}
