/** Kalkulator biasa, PPN, dan diskon/margin tanpa bergantung backend. */
import { useState } from 'react'
import { Link } from 'react-router'
import { FiPercent } from 'react-icons/fi'
import Input from '../../components/atoms/Input.jsx'
import Switch from '../../components/atoms/Switch.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import { formatRupiah } from '../../utils/formatters.js'
import FormHelp from '../../components/molecules/FormHelp.jsx'

const links = [
  { to: '/calculator', label: 'Biasa' },
  { to: '/calculator/ppn', label: 'PPN' },
  { to: '/calculator/discount', label: 'Diskon & Margin' },
]

const valid = (n) => Number.isFinite(n) ? n : 0
const money = (n) => formatRupiah(Math.round(valid(n)))

function BasicCalculator() {
  const [display, setDisplay] = useState('0')
  const [stored, setStored] = useState(null)
  const [operator, setOperator] = useState(null)
  const [fresh, setFresh] = useState(false)
  const [error, setError] = useState('')
  const apply = (a, b, op) => op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : b === 0 ? NaN : a / b
  const press = (key) => {
    setError('')
    if (key === 'C') { setDisplay('0'); setStored(null); setOperator(null); setFresh(false); return }
    if (key === '⌫') { setDisplay(display.length <= 1 ? '0' : display.slice(0, -1)); return }
    if (key === '±') { setDisplay(String(-Number(display))); return }
    if (key === '%') { setDisplay(String(Number(display) / 100)); return }
    if (['+', '−', '×', '÷'].includes(key)) { setStored(Number(display)); setOperator(key); setFresh(true); return }
    if (key === '=') {
      if (stored === null || !operator) return
      const result = apply(stored, Number(display), operator)
      if (!Number.isFinite(result)) { setError('Tidak bisa dibagi nol'); setDisplay('0') }
      else setDisplay(String(Math.round(result * 1e9) / 1e9))
      setStored(null); setOperator(null); setFresh(true); return
    }
    if (key === '.' && !fresh && display.includes('.')) return
    if (fresh || display === '0') { setDisplay(key === '.' ? '0.' : key); setFresh(false) }
    else if (display.length < 15) setDisplay(display + key)
  }
  return <div className="mx-auto max-w-sm rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
    <div className="flex h-24 flex-col items-end justify-center overflow-hidden rounded-xl bg-slate-900 px-4 text-white">
      <span className="text-xs text-slate-400">{stored !== null ? `${stored} ${operator}` : 'Kalkulator'}</span>
      <output className="max-w-full overflow-hidden text-right text-3xl font-semibold tabular-nums" aria-live="polite">{display}</output>
    </div>
    {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    <div className="mt-3 grid grid-cols-4 gap-2">{['C', '⌫', '%', '÷', '7','8','9','×','4','5','6','−','1','2','3','+','±','0','.','='].map((key) => <button key={key} type="button" onClick={() => press(key)} aria-label={key} className={`h-14 cursor-pointer rounded-xl text-lg font-semibold transition-[transform,background-color] active:scale-95 ${key === '=' ? 'bg-blue-600 text-white hover:bg-blue-700' : ['÷','×','−','+'].includes(key) ? 'bg-blue-50 text-blue-700 hover:bg-blue-100' : 'bg-slate-100 text-slate-800 hover:bg-slate-200'}`}>{key}</button>)}</div>
  </div>
}

function PpnCalculator() {
  const [amount, setAmount] = useState('1000000')
  const [rate, setRate] = useState('11')
  const [inclusive, setInclusive] = useState(false)
  const n = Math.max(0, valid(Number(amount)))
  const r = Math.max(0, valid(Number(rate))) / 100
  const base = inclusive ? n / (1 + r) : n
  const tax = base * r
  return <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:grid-cols-2 lg:items-start">
    <div className="space-y-4">
    <Input id="ppn-amount" label="Nominal (Rp)" type="number" min="0" value={amount} onChange={e => setAmount(e.target.value)} />
    <Input id="ppn-rate" label="Tarif PPN (%)" type="number" min="0" step="0.1" value={rate} onChange={e => setRate(e.target.value)} hint="Tarif bisa diubah sesuai transaksi; periksa ketentuan pajak yang berlaku." />
    <Switch label="Nominal sudah termasuk PPN" checked={inclusive} onChange={setInclusive} />
    </div>
    <ResultRows rows={[["Dasar Pengenaan Pajak",base],["PPN",tax],["Total termasuk PPN",base+tax]]} />
  </div>
}

function DiscountCalculator() {
  const [price, setPrice] = useState('1000000')
  const [discount, setDiscount] = useState('10')
  const [cost, setCost] = useState('600000')
  const p = Math.max(0, valid(Number(price)))
  const d = Math.min(100, Math.max(0, valid(Number(discount))))
  const c = Math.max(0, valid(Number(cost)))
  const sell = p * (1 - d / 100)
  const profit = sell - c
  return <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:grid-cols-2 lg:items-start">
    <div className="space-y-4">
    <Input id="calc-price" label="Harga awal (Rp)" type="number" min="0" value={price} onChange={e => setPrice(e.target.value)} />
    <Input id="calc-discount" label="Diskon (%)" type="number" min="0" max="100" value={discount} onChange={e => setDiscount(e.target.value)} />
    <Input id="calc-cost" label="Modal atau biaya barang (Rp)" type="number" min="0" value={cost} onChange={e => setCost(e.target.value)} />
    </div>
    <div className="space-y-4">
    <ResultRows rows={[["Potongan",p-sell],["Harga setelah diskon",sell],["Laba / rugi",profit]]} />
    </div>
    <p className="text-sm text-slate-600">Margin: <strong>{sell ? (profit / sell * 100).toFixed(1) : '0.0'}%</strong> · Markup: <strong>{c ? (profit / c * 100).toFixed(1) : '0.0'}%</strong></p>
  </div>
}

function ResultRows({ rows }) { return <div className="space-y-2 rounded-xl bg-blue-50 p-4">{rows.map(([label,value]) => <div key={label} className="flex justify-between gap-3 text-sm"><span className="text-slate-600">{label}</span><strong className="text-right text-blue-900 tabular-nums">{money(value)}</strong></div>)}</div> }

export default function CalculatorPage({ kind = 'basic' }) {
  const active = kind === 'ppn' ? links[1].to : kind === 'discount' ? links[2].to : links[0].to
  return <div className="space-y-4">
    <PageHeader dataTour={kind === 'basic' ? 'calculator-basic' : kind === 'ppn' ? 'calculator-ppn' : 'calculator-discount'} art eyebrow="Tools · kalkulator" title={kind === 'basic' ? 'Kalkulator' : kind === 'ppn' ? 'Kalkulator PPN' : 'Diskon & Margin'} subtitle="Alat hitung cepat, hasil tidak otomatis dicatat ke jurnal." />
    <FormHelp id="calculator" /><nav aria-label="Jenis kalkulator" className="flex gap-2 overflow-x-auto pb-1">{links.map(({to,label}) => <Link key={to} to={to} aria-current={active === to ? 'page' : undefined} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${active === to ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-blue-50'}`}>{label}</Link>)}</nav>
    {kind === 'basic' ? <BasicCalculator /> : kind === 'ppn' ? <PpnCalculator /> : <DiscountCalculator />}
    {kind !== 'basic' && <p className="flex items-center gap-1.5 text-xs text-slate-500"><FiPercent aria-hidden /> Simulasi; bukan pengganti pemeriksaan pajak/akuntansi.</p>}
  </div>
}
