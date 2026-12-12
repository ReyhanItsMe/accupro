/**
 * Form input jurnal double-entry (Debit & Kredit).
 * - Baris dinamis (tambah/hapus, minimal 2), pilih akun (dikelompokkan per tipe),
 *   nominal per sisi via CurrencyInput (mengisi satu sisi mengosongkan sisi lain).
 * - Indikator seimbang real-time & validasi dari utils/accountingValidator.
 * - `onSubmit({ date, description, lines })` dipanggil hanya bila valid.
 */
import Workspace from '../layout/Workspace.jsx'
import { useState } from 'react'
import { FiPlus, FiTrash2, FiCheckCircle, FiAlertCircle } from 'react-icons/fi'
import Button from '../atoms/Button.jsx'
import Input from '../atoms/Input.jsx'
import Select from '../atoms/Select.jsx'
import CurrencyInput from '../atoms/CurrencyInput.jsx'
import { summarizeLines, validateJournal } from '../../utils/accountingValidator.js'
import { formatRupiah } from '../../utils/formatters.js'
import FormHelp from '../molecules/FormHelp.jsx'

const EMPTY_LINE = { accountCode: '', debit: 0, credit: 0 }

function todayISO() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

/** Akun dikelompokkan per tipe untuk <optgroup>. */
function groupAccounts(accounts) {
  const groups = new Map()
  for (const account of accounts) {
    if (!groups.has(account.type)) groups.set(account.type, [])
    groups.get(account.type).push(account)
  }
  return [...groups.entries()]
}

export default function JournalForm({ accounts = [], onSubmit, onCancel, submitting = false }) {
  const [date, setDate] = useState(todayISO)
  const [description, setDescription] = useState('')
  const [lines, setLines] = useState([
    { ...EMPTY_LINE, id: 'line-1' },
    { ...EMPTY_LINE, id: 'line-2' },
  ])
  const [errors, setErrors] = useState([])

  const accountGroups = groupAccounts(accounts)
  const accountName = (code) => accounts.find((account) => account.code === code)?.name ?? code

  function updateLine(id, patch) {
    setLines((prev) => prev.map((line) => (line.id === id ? { ...line, ...patch } : line)))
  }

  function addLine() {
    setLines((prev) => [...prev, { ...EMPTY_LINE, id: `line-${crypto.randomUUID()}` }])
  }

  function removeLine(id) {
    setLines((prev) => (prev.length > 2 ? prev.filter((line) => line.id !== id) : prev))
  }

  function handleSubmit(event) {
    event.preventDefault()

    const payloadLines = lines.map((line) => ({
      accountCode: line.accountCode,
      accountName: accountName(line.accountCode),
      debit: line.debit || 0,
      credit: line.credit || 0,
    }))

    const missing = []
    if (!date) missing.push('Tanggal wajib diisi.')
    if (!description.trim()) missing.push('Keterangan wajib diisi.')
    const result = validateJournal(payloadLines)
    const allErrors = [...missing, ...result.errors]

    setErrors(allErrors)
    if (allErrors.length > 0) return
    onSubmit({ date, description: description.trim(), lines: payloadLines })
  }

  const { totalDebit, totalCredit } = summarizeLines(lines)
  const balanced = totalDebit > 0 && totalDebit === totalCredit

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4"><FormHelp id="journal-new" />
      <Workspace aside={<>
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        {/* Ringkasan keseimbangan */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 text-sm">
          <div className="flex gap-5 tabular-nums">
            <span className="text-slate-500">
              Debit <strong className="text-slate-900">{formatRupiah(totalDebit)}</strong>
            </span>
            <span className="text-slate-500">
              Kredit <strong className="text-slate-900">{formatRupiah(totalCredit)}</strong>
            </span>
          </div>
          {balanced ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
              <FiCheckCircle aria-hidden /> Seimbang
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
              <FiAlertCircle aria-hidden />
              {totalDebit === 0 && totalCredit === 0
                ? 'Isi nominal'
                : `Selisih ${formatRupiah(Math.abs(totalDebit - totalCredit))}`}
            </span>
          )}
        </div>
        </section>

      {errors.length > 0 && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <p className="font-semibold">Periksa kembali:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>
            Batal
          </Button>
        )}
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Menyimpan…' : 'Simpan Jurnal'}
        </Button>
      </div>
      </>}>
      {/* Detail jurnal */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-4 sm:grid-cols-[170px_1fr]">
          <Input label="Tanggal" name="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          <Input
            label="Keterangan"
            name="description"
            placeholder="cth. Pembayaran sewa bulan November"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
        </div>
      </section>

      {/* Baris jurnal */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Baris Jurnal</h2>
          <Button type="button" variant="secondary" size="sm" onClick={addLine}>
            <FiPlus aria-hidden />
            Tambah Baris
          </Button>
        </div>

        <ul className="space-y-2">
          {lines.map((line, index) => (
            <li
              key={line.id}
              className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-2 sm:grid-cols-[minmax(0,1fr)_150px_150px_40px] sm:items-end"
            >
              <Select
                label={`Akun #${index + 1}`}
                aria-label={`Akun baris ${index + 1}`}
                value={line.accountCode}
                onChange={(e) => updateLine(line.id, { accountCode: e.target.value })}
              >
                <option value="">Pilih akun…</option>
                {accountGroups.map(([type, items]) => (
                  <optgroup key={type} label={type}>
                    {items.map((account) => (
                      <option key={account.code} value={account.code}>
                        {account.code} · {account.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </Select>
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium text-slate-700">Debit</span>
                <CurrencyInput
                  aria-label={`Debit baris ${index + 1}`}
                  value={line.debit}
                  onChange={(value) => updateLine(line.id, { debit: value, credit: 0 })}
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium text-slate-700">Kredit</span>
                <CurrencyInput
                  aria-label={`Kredit baris ${index + 1}`}
                  value={line.credit}
                  onChange={(value) => updateLine(line.id, { credit: value, debit: 0 })}
                />
              </div>
              <button
                type="button"
                onClick={() => removeLine(line.id)}
                disabled={lines.length <= 2}
                aria-label={`Hapus baris ${index + 1}`}
                className="grid h-10 w-10 cursor-pointer place-items-center justify-self-end rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-slate-400"
              >
                <FiTrash2 className="h-5 w-5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>

      </section>

      </Workspace>
    </form>
  )
}
