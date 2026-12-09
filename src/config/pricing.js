// Katalog publik dibundel di frontend agar dapat dilihat tanpa internet/lisensi.
// Perubahan harga membutuhkan rilis APK baru; tidak dipakai untuk verifikasi lisensi native.
// "Bulan" pada lisensi manual = 30 hari; paket tahunan = 365 hari.
export const pricePlans = Object.freeze([
  { id: '1-month', label: '1 Bulan', months: 1, days: 30, price: 15_000 },
  { id: '2-months', label: '2 Bulan', months: 2, days: 60, price: 25_000 },
  { id: '3-months', label: '3 Bulan', months: 3, days: 90, price: 35_000 },
  { id: '6-months', label: '6 Bulan', months: 6, days: 180, price: 60_000 },
  { id: '1-year', label: '1 Tahun', months: 12, days: 365, price: 100_000 },
])

export const formatPrice = value => `Rp ${new Intl.NumberFormat('id-ID').format(value)}`
