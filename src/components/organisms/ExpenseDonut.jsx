/** Diagram donat: komposisi pengeluaran per akun beban (recharts). `data` dari utils/reporting.expenseBreakdown. */
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { compactRupiah, formatRupiah } from '../../utils/formatters.js'

const COLORS = ['#2563eb', '#6366f1', '#0ea5e9', '#8b5cf6', '#14b8a6', '#f59e0b']

const tooltipStyle = {
  borderRadius: 12,
  border: '1px solid #e2e8f0',
  boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
  fontSize: 12,
  padding: '8px 12px',
}

export default function ExpenseDonut({ data = [] }) {
  const total = data.reduce((sum, item) => sum + item.value, 0)

  if (data.length === 0) {
    return <p className="py-10 text-center text-sm text-slate-500">Belum ada pengeluaran.</p>
  }

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row [&_.recharts-wrapper]:outline-none [&_.recharts-surface]:outline-none">
      <div className="relative h-40 w-40 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart accessibilityLayer={false}>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius={56}
              outerRadius={76}
              paddingAngle={3}
              stroke="none"
              startAngle={90}
              endAngle={-270}
            >
              {data.map((entry, index) => (
                <Cell key={entry.code} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value, name) => [formatRupiah(value), name]}
              contentStyle={tooltipStyle}
              itemStyle={{ padding: 0 }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[11px] text-slate-500">Total beban</span>
          <span className="text-sm font-bold text-slate-900 tabular-nums">{compactRupiah(total)}</span>
        </div>
      </div>

      <ul className="w-full space-y-2 text-sm">
        {data.map((item, index) => (
          <li key={item.code} className="flex items-center gap-2">
            <span
              aria-hidden
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: COLORS[index % COLORS.length] }}
            />
            <span className="flex-1 truncate text-slate-700">{item.name}</span>
            <span className="text-slate-500 tabular-nums">
              {total > 0 ? Math.round((item.value / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
