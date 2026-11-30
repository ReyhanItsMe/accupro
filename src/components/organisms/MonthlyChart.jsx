/** Diagram batang: Pemasukan vs Pengeluaran per bulan (recharts). `data` dari utils/reporting.monthlySeries. */
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { compactRupiah, formatRupiah } from '../../utils/formatters.js'

const tooltipStyle = {
  borderRadius: 12,
  border: '1px solid #e2e8f0',
  boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
  fontSize: 12,
  padding: '8px 12px',
}

export default function MonthlyChart({ data = [] }) {
  return (
    <div className="w-full min-w-0 [&_.recharts-wrapper]:outline-none [&_.recharts-surface]:outline-none">
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            accessibilityLayer={false}
            margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
            barGap={4}
          >
            <CartesianGrid vertical={false} stroke="#e2e8f0" strokeDasharray="3 3" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12, fill: '#64748b' }}
              dy={6}
            />
            <YAxis
              tickFormatter={(value) => compactRupiah(value)}
              tickLine={false}
              axisLine={false}
              width={52}
              tick={{ fontSize: 11, fill: '#94a3b8' }}
            />
            <Tooltip
              cursor={{ fill: 'rgba(15,23,42,0.04)' }}
              formatter={(value, name) => [formatRupiah(value), name]}
              contentStyle={tooltipStyle}
              labelStyle={{ fontWeight: 600, marginBottom: 4 }}
              itemStyle={{ padding: 0 }}
            />
            <Bar dataKey="pemasukan" name="Pemasukan" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={28} />
            <Bar dataKey="pengeluaran" name="Pengeluaran" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <ul className="mt-2 flex items-center gap-4 text-xs text-slate-600">
        <li className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" aria-hidden /> Pemasukan
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" aria-hidden /> Pengeluaran
        </li>
      </ul>
    </div>
  )
}
