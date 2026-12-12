/**
 * Grafik untuk halaman Statistik (recharts). Satu komponen, tiga jenis:
 * - bars: batang per kategori. Dengan `signColors`, nilai negatif berwarna rose dan positif emerald.
 * - area: garis area untuk beberapa seri (mis. gaji bersih dan PPh).
 * - donut: komposisi, dengan total di tengah.
 * Dimuat lewat React.lazy dari halaman, jadi recharts tidak ikut di bundle awal.
 */
import { Area, AreaChart, Bar, BarChart, Cell, CartesianGrid, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { compactRupiah, formatRupiah } from '../../utils/formatters.js'
import { PALETTE } from '../../pages/statistics/statsPalette.js'


const tooltipStyle = {
  borderRadius: 12,
  border: '1px solid #e2e8f0',
  boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
  fontSize: 12,
  padding: '8px 12px',
}

const COLOR_UP = '#10b981'
const COLOR_DOWN = '#f43f5e'

export default function StatsChart({ kind = 'bars', data = [], series = [], height = 220, signColors = false, valueKey = 'value', centerLabel = '', centerValue = '' }) {
  if (kind === 'donut') {
    const total = data.reduce((sum, item) => sum + item.value, 0)
    return <div className="relative w-full min-w-0">
      <div style={{ height }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart accessibilityLayer={false}>
            <Pie data={data} dataKey="value" nameKey="label" innerRadius="62%" outerRadius="92%" paddingAngle={2} stroke="none" isAnimationActive={false}>
              {data.map((item, index) => <Cell key={item.label} fill={PALETTE[index % PALETTE.length]} />)}
            </Pie>
            <Tooltip formatter={value => formatRupiah(value)} contentStyle={tooltipStyle} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      {total > 0 && <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div><p className="text-[11px] text-slate-500">{centerLabel}</p><p className="text-sm font-bold text-slate-900 tabular-nums">{centerValue}</p></div>
      </div>}
    </div>
  }

  if (kind === 'area') {
    return <div style={{ height }} className="w-full min-w-0 [&_.recharts-surface]:outline-none">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} accessibilityLayer={false} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <defs>
            {series.map((s, index) => <linearGradient key={s.key} id={`stats-grad-${index}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color ?? PALETTE[index]} stopOpacity={0.28} />
              <stop offset="100%" stopColor={s.color ?? PALETTE[index]} stopOpacity={0} />
            </linearGradient>)}
          </defs>
          <CartesianGrid vertical={false} stroke="#e2e8f0" strokeDasharray="3 3" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#64748b' }} dy={6} />
          <YAxis tickFormatter={value => compactRupiah(value)} tickLine={false} axisLine={false} width={52} tick={{ fontSize: 11, fill: '#94a3b8' }} />
          <Tooltip formatter={value => formatRupiah(value)} contentStyle={tooltipStyle} />
          {series.map((s, index) => <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color ?? PALETTE[index]} strokeWidth={2} fill={`url(#stats-grad-${index})`} isAnimationActive={false} />)}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  }

  return <div style={{ height }} className="w-full min-w-0 [&_.recharts-surface]:outline-none">
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} accessibilityLayer={false} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="#e2e8f0" strokeDasharray="3 3" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} dy={6} interval="preserveStartEnd" />
        <YAxis tickFormatter={value => compactRupiah(value)} tickLine={false} axisLine={false} width={52} tick={{ fontSize: 11, fill: '#94a3b8' }} />
        <Tooltip cursor={{ fill: 'rgba(15,23,42,0.04)' }} formatter={value => formatRupiah(value)} contentStyle={tooltipStyle} />
        <Bar dataKey={valueKey} name={series[0]?.label ?? 'Nilai'} radius={[6, 6, 0, 0]} isAnimationActive={false}>
          {data.map((item, index) => <Cell key={`${item.label}-${index}`} fill={signColors ? (item[valueKey] < 0 ? COLOR_DOWN : COLOR_UP) : (series[0]?.color ?? PALETTE[0])} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  </div>
}
