/**
 * Validasi awal keseimbangan Debit == Kredit di form.
 * Validasi di sini hanya untuk UX; validasi final tetap dilakukan di backend Go (SQLite).
 */

/** Angka dibulatkan ke satuan Rupiah terdecil agar aman dari selisih desimal. */
function toInteger(value) {
  const n = Number(value)
  return Number.isFinite(n) ? Math.round(n) : 0
}

/**
 * Menjumlahkan seluruh baris jurnal.
 * @param {Array<{debit?: number, credit?: number}>} lines
 * @returns {{ totalDebit: number, totalCredit: number }}
 */
export function summarizeLines(lines = []) {
  return lines.reduce(
    (acc, line) => ({
      totalDebit: acc.totalDebit + toInteger(line?.debit),
      totalCredit: acc.totalCredit + toInteger(line?.credit),
    }),
    { totalDebit: 0, totalCredit: 0 },
  )
}

/**
 * Memeriksa satu baris: wajib punya akun, dan bernilai Debit ATAU Kredit (tidak keduanya).
 * @returns {string | null} pesan error, atau null bila baris valid.
 */
export function validateLine(line) {
  if (!line?.accountCode) return 'Akun wajib dipilih.'
  const debit = toInteger(line.debit)
  const credit = toInteger(line.credit)
  if (!Number.isSafeInteger(Number(line.debit || 0)) || !Number.isSafeInteger(Number(line.credit || 0))) return 'Nominal harus bilangan bulat yang aman.'
  if (debit < 0 || credit < 0) return 'Nominal tidak boleh negatif.'
  if (debit > 0 && credit > 0) return 'Satu baris hanya boleh Debit atau Kredit, tidak keduanya.'
  if (debit === 0 && credit === 0) return 'Nominal Debit atau Kredit wajib diisi.'
  return null
}

/**
 * Validasi keseluruhan jurnal double-entry.
 * @param {Array} lines
 * @returns {{ isValid: boolean, errors: string[], totalDebit: number, totalCredit: number }}
 */
export function validateJournal(lines = []) {
  const errors = []
  const list = Array.isArray(lines) ? lines : []

  if (list.length < 2) {
    errors.push('Jurnal minimal terdiri dari 2 baris (Debit & Kredit).')
  }

  list.forEach((line, index) => {
    const message = validateLine(line)
    if (message) errors.push(`Baris ${index + 1}: ${message}`)
  })

  const { totalDebit, totalCredit } = summarizeLines(list)
  if (totalDebit <= 0) errors.push('Total Debit harus lebih dari 0.')
  if (totalDebit !== totalCredit) {
    errors.push(`Tidak seimbang: total Debit ${totalDebit} ≠ total Kredit ${totalCredit}.`)
  }

  return { isValid: errors.length === 0, errors, totalDebit, totalCredit }
}
