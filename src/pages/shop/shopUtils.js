/** Helper kecil untuk halaman kasir. Semua hitungan final tetap dilakukan backend. */

export const todayISO = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

export const newKey = () => crypto.randomUUID()

/** Mengambil angka rupiah dari input teks; karakter selain digit dibuang. */
export const toInt = (value) => Number(String(value ?? '').replace(/\D/g, '')) || 0

export const METHOD_LABEL = { CASH: 'Tunai', TRANSFER: 'Transfer', QRIS: 'QRIS', DEBIT: 'Kartu debit', CREDIT: 'Kredit (piutang)' }

export const METHOD_OPTIONS = [
  { value: 'CASH', label: 'Tunai' },
  { value: 'TRANSFER', label: 'Transfer bank' },
  { value: 'QRIS', label: 'QRIS' },
  { value: 'DEBIT', label: 'Kartu debit' },
  { value: 'CREDIT', label: 'Kredit (piutang pelanggan)' },
]

export function formatTime(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
}
