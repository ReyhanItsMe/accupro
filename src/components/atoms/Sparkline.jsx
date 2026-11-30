/** Tren ringkas berbasis SVG, tanpa library tambahan. Nilai & judul tetap tersedia sebagai teks di luar chart. */
export default function Sparkline({ values = [], color = '#2563eb', label = 'Tren saldo' }) {
  if (values.length < 2) return null
  const min = Math.min(...values)
  const max = Math.max(...values)
  const spread = max - min || 1
  const points = values.map((v, index) => `${(index / (values.length - 1) * 580 + 10).toFixed(1)},${(90 - (v - min) / spread * 70).toFixed(1)}`).join(' ')
  const area = `10,100 ${points} 590,100`
  return <svg viewBox="0 0 600 105" preserveAspectRatio="none" role="img" aria-label={`${label}, ${values.length} data`} className="h-20 w-full overflow-visible">
    <polygon points={area} fill={color} fillOpacity="0.09" />
    <polyline points={points} fill="none" stroke={color} strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
}
