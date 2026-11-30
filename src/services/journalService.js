/**
 * Satu-satunya tempat UI mengambil/mengubah data jurnal.
 * Selama v0.13: browser dan shell Tauri sama-sama memakai mockData + jurnal pengguna
 * di localStorage WebView. Perintah Rust/SQLite belum terimplementasi. Setelah backend
 * persistent siap, migrasikan data lebih dulu lalu aktifkan command native di tauriBridge.
 * Delay simulasi mempertahankan loading skeleton.
 */
import { callCommand } from './tauriBridge.js'
import { mockAccounts, mockJournals } from './mockData.js'

export const SIMULATED_DELAY_MS = 400
const LOCAL_KEY = 'accupro.journals.local'

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Jurnal yang dibuat pengguna di browser (tidak ada di Rust). */
function readLocalJournals() {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '[]')
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

function writeLocalJournals(list) {
  // Jangan laporkan sukses saat penyimpanan gagal (kuota browser penuh / private mode).
  localStorage.setItem(LOCAL_KEY, JSON.stringify(list))
}

const newestFirst = (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)

function createId(date) {
  const stamp = date.replace(/-/g, '')
  return `JRN-${stamp}-${Date.now().toString(36).toUpperCase()}`
}

export const journalService = {
  /** @returns {Promise<Array>} daftar jurnal, terbaru dulu. */
  listJournals() {
    return callCommand(
      'list_journals',
      {},
      async () => {
        await wait(SIMULATED_DELAY_MS)
        return [...mockJournals, ...readLocalJournals()].sort(newestFirst)
      },
    )
  },

  /** @returns {Promise<Array>} daftar akun (chart of accounts). */
  listAccounts() {
    return callCommand('list_accounts', {}, async () => mockAccounts)
  },

  /**
   * Simpan jurnal baru. `input` = { date, description, lines: [{ accountCode, accountName, debit, credit }] }.
   * Di browser: disimpan ke localStorage dan digabung dengan mockData oleh listJournals().
   */
  createJournal(input) {
    return callCommand(
      'create_journal',
      { input },
      async () => {
        await wait(SIMULATED_DELAY_MS)
        const journal = {
          id: createId(input.date),
          date: input.date,
          description: input.description.trim(),
          lines: input.lines.map(({ accountCode, accountName, debit, credit }) => ({
            accountCode,
            accountName,
            debit: Math.round(debit || 0),
            credit: Math.round(credit || 0),
          })),
        }
        writeLocalJournals([journal, ...readLocalJournals()])
        return journal
      },
    )
  },
}
