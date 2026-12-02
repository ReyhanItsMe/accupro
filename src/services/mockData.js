/**
 * Data dummy saat tes tampilan di browser HP / vite dev (tanpa backend Go).
 * Di aplikasi native, data asli datang dari SQLite Go melalui facade kompatibilitas.
 *
 * Bentuk data di sini sekaligus menjadi "kontrak" sementara antara UI dan backend:
 *  Account : { code, name, type, normalBalance }
 *  Journal : { id, date, description, lines: [{ accountCode, accountName, debit, credit }] }
 *
 * Jurnal contoh membentang Jun–Nov 2026 supaya ringkasan & chart Dashboard terlihat hidup.
 */

export const mockAccounts = [
  { code: '1-1000', name: 'Kas', type: 'Aset', normalBalance: 'debit' },
  { code: '1-1100', name: 'Bank', type: 'Aset', normalBalance: 'debit' },
  { code: '1-1200', name: 'Piutang Usaha', type: 'Aset', normalBalance: 'debit' },
  { code: '1-1300', name: 'Peralatan', type: 'Aset', normalBalance: 'debit' },
  { code: '2-1000', name: 'Utang Usaha', type: 'Kewajiban', normalBalance: 'kredit' },
  { code: '3-1000', name: 'Modal Pemilik', type: 'Ekuitas', normalBalance: 'kredit' },
  { code: '4-1000', name: 'Pendapatan Jasa', type: 'Pendapatan', normalBalance: 'kredit' },
  { code: '5-1000', name: 'Beban Sewa', type: 'Beban', normalBalance: 'debit' },
  { code: '5-2000', name: 'Beban Gaji', type: 'Beban', normalBalance: 'debit' },
  { code: '5-3000', name: 'Beban Listrik & Internet', type: 'Beban', normalBalance: 'debit' },
]

const accountName = Object.fromEntries(mockAccounts.map((account) => [account.code, account.name]))

/** Sisi satu jurnal: [kode, nominal] atau beberapa pasangan [[kode, nominal], ...]. */
function toLines(side, isDebit) {
  const pairs = Array.isArray(side[0]) ? side : [side]
  return pairs.map(([code, amount]) => ({
    accountCode: code,
    accountName: accountName[code] ?? code,
    debit: isDebit ? amount : 0,
    credit: isDebit ? 0 : amount,
  }))
}

/** Membuat jurnal seimbang dengan notasi ringkas. */
function journal(id, date, description, debitSide, creditSide) {
  return { id, date, description, lines: [...toLines(debitSide, true), ...toLines(creditSide, false)] }
}

// Urutan kronologis (Jun → Nov 2026)
const chronological = [
  journal('JRN-202606-001', '2026-06-02', 'Setoran modal awal pemilik', ['1-1100', 15000000], ['3-1000', 15000000]),
  journal('JRN-202606-002', '2026-06-05', 'Tarik kas dari bank untuk kas kecil', ['1-1000', 3000000], ['1-1100', 3000000]),
  journal('JRN-202606-003', '2026-06-12', 'Pendapatan jasa pembukuan klien B', ['1-1100', 4500000], ['4-1000', 4500000]),
  journal('JRN-202606-004', '2026-06-15', 'Bayar sewa koperasi', ['5-1000', 1200000], ['1-1000', 1200000]),
  journal('JRN-202606-005', '2026-06-25', 'Bayar gaji staf', ['5-2000', 1800000], ['1-1100', 1800000]),

  journal('JRN-202607-001', '2026-07-03', 'Pendapatan jasa konsultasi pajak', ['1-1100', 6000000], ['4-1000', 6000000]),
  journal('JRN-202607-002', '2026-07-10', 'Tarik kas dari bank untuk kas kecil', ['1-1000', 2000000], ['1-1100', 2000000]),
  journal('JRN-202607-003', '2026-07-15', 'Bayar sewa koperasi', ['5-1000', 1200000], ['1-1000', 1200000]),
  journal('JRN-202607-004', '2026-07-25', 'Bayar gaji staf', ['5-2000', 1800000], ['1-1100', 1800000]),
  journal('JRN-202607-005', '2026-07-28', 'Bayar listrik & internet kantor', ['5-3000', 650000], ['1-1000', 650000]),

  journal('JRN-202608-001', '2026-08-05', 'Pendapatan jasa pembukuan klien A', ['1-1100', 3500000], ['4-1000', 3500000]),
  journal('JRN-202608-002', '2026-08-08', 'Pembelian laptop kantor', ['1-1300', 7500000], ['1-1100', 7500000]),
  journal('JRN-202608-003', '2026-08-15', 'Bayar sewa koperasi', ['5-1000', 1200000], ['1-1000', 1200000]),
  journal('JRN-202608-004', '2026-08-25', 'Bayar gaji staf', ['5-2000', 1800000], ['1-1100', 1800000]),
  journal('JRN-202608-005', '2026-08-30', 'Tarik kas dari bank untuk kas kecil', ['1-1000', 1500000], ['1-1100', 1500000]),

  journal('JRN-202609-001', '2026-09-04', 'Pendapatan jasa konsultasi pajak', ['1-1100', 5200000], ['4-1000', 5200000]),
  journal('JRN-202609-002', '2026-09-15', 'Bayar sewa koperasi', ['5-1000', 1200000], ['1-1000', 1200000]),
  journal('JRN-202609-003', '2026-09-24', 'Bayar gaji staf', ['5-2000', 1800000], ['1-1100', 1800000]),
  journal('JRN-202609-004', '2026-09-27', 'Bayar listrik & internet kantor', ['5-3000', 650000], ['1-1000', 650000]),

  journal('JRN-202610-001', '2026-10-06', 'Pendapatan jasa pembukuan klien C', ['1-1100', 4000000], ['4-1000', 4000000]),
  journal('JRN-202610-002', '2026-10-10', 'Tarik kas dari bank untuk kas kecil', ['1-1000', 2000000], ['1-1100', 2000000]),
  journal('JRN-202610-003', '2026-10-15', 'Bayar sewa koperasi', ['5-1000', 1200000], ['1-1000', 1200000]),
  journal('JRN-202610-004', '2026-10-25', 'Bayar gaji staf', ['5-2000', 1800000], ['1-1100', 1800000]),

  journal('JRN-202611-001', '2026-11-03', 'Penambahan modal pemilik', ['1-1000', 5000000], ['3-1000', 5000000]),
  journal('JRN-202611-002', '2026-11-10', 'Pendapatan jasa pembukuan klien A', ['1-1100', 2500000], ['4-1000', 2500000]),
  journal('JRN-202611-003', '2026-11-15', 'Bayar sewa koperasi bulan November', ['5-1000', 1200000], ['1-1000', 1200000]),
  journal('JRN-202611-004', '2026-11-25', 'Bayar gaji staf administrasi', ['5-2000', 1800000], ['1-1100', 1800000]),
]

/** Daftar jurnal, terbaru dulu (kronologis terbalik). */
export const mockJournals = [...chronological].reverse()
