import Workspace from '../../components/layout/Workspace.jsx'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { formatRupiah } from '../../utils/formatters.js'
import { useTrashRecord } from '../../hooks/useTrashRecord.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import Button from '../../components/atoms/Button.jsx'
import Checkbox from '../../components/atoms/Checkbox.jsx'
import useConfirmDialog from '../../hooks/useConfirmDialog.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import FormHelp from '../../components/molecules/FormHelp.jsx'

const today = () => {
  const date = new Date()
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
const monthNames = Array.from({ length: 12 }, (_, index) => new Intl.DateTimeFormat('id-ID', { month: 'long' }).format(new Date(2026, index, 1)))

export default function PayrollPage() {
  const [employees, setEmployees] = useState([])
  const [history, setHistory] = useState(null)
  const [accounts, setAccounts] = useState([])
  const [newName, setNewName] = useState('')
  const [employee, setEmployee] = useState('')
  const [month, setMonth] = useState(() => today().slice(0, 7))
  const [date, setDate] = useState(today)
  const [base, setBase] = useState('')
  const [allowance, setAllowance] = useState('0')
  const [deduction, setDeduction] = useState('0')
  const [tax, setTax] = useState('0')
  const [expense, setExpense] = useState('')
  const [cash, setCash] = useState('')
  const [taxAccount, setTaxAccount] = useState('')
  const [refundAccount, setRefundAccount] = useState('')
  const [deductionAccount, setDeductionAccount] = useState('')
  const [key, setKey] = useState(() => crypto.randomUUID())
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [profiles, setProfiles] = useState({})
  const [profilesYear, setProfilesYear] = useState(null)
  const [profileLoading, setProfileLoading] = useState(false)
  const [ptkp, setPTKP] = useState('TK/0')
  const [employmentStart, setEmploymentStart] = useState('1')
  const [employmentEnd, setEmploymentEnd] = useState('12')
  const [taxSubjectFullYear, setTaxSubjectFullYear] = useState(false)
  const [pension, setPension] = useState('0')
  const [auto, setAuto] = useState(true)
  const [preview, setPreview] = useState(null)
  const ready = isRealBackend()
  const { requestConfirmation, confirmationDialog } = useConfirmDialog()
  const taxYear = Number(month.slice(0, 4))

  const load = useCallback(async () => {
    if (!ready) return
    setProfileLoading(true)
    setProfiles({})
    setProfilesYear(null)
    try {
      const [accountRows, employeeRows, payrollRows, profileRows] = await Promise.all([
        callBackend('get_accounts'),
        callBackend('get_employees'),
        callBackend('get_payroll_history'),
        callBackend('get_employee_tax_profiles', { tax_year: taxYear }),
      ])
      setAccounts(accountRows.filter(account => account.is_active))
      setEmployees(employeeRows)
      setHistory(payrollRows)
      setProfiles(profileRows)
      setProfilesYear(taxYear)
      const currentProfile = profileRows[employee]
      setPTKP(currentProfile?.ptkp ?? 'TK/0')
      setEmploymentStart(String(currentProfile?.start_month ?? 1))
      setEmploymentEnd(String(currentProfile?.end_month ?? 12))
      setTaxSubjectFullYear(currentProfile?.tax_subject_full_year === true)
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setProfileLoading(false)
    }
  }, [ready, taxYear, employee])
  const { requestTrash, trashDialog } = useTrashRecord(load)

  useEffect(() => { void Promise.resolve().then(load) }, [load])

  async function add(event) {
    event.preventDefault()
    setError('')
    try {
      await callBackend('add_employee', { name: newName })
      setNewName('')
      await load()
    } catch (addError) { setError(addError.message) }
  }

  async function post(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    setPreview(null)
    const numbers = [base, allowance, deduction, auto ? pension : tax].map(Number)
    if (!numbers.every(number => Number.isSafeInteger(number) && number >= 0)) {
      setError('Nominal harus bilangan rupiah tidak negatif.')
      return
    }
    setBusy(true)
    try {
      const payload = {
        employee_id: employee,
        month,
        paid_date: date,
        expense_account_id: expense,
        cash_account_id: cash,
        tax_account_id: taxAccount,
        refund_account_id: refundAccount,
        deduction_account_id: deductionAccount,
        base_salary: numbers[0],
        allowance: numbers[1],
        other_deduction: numbers[2],
        pension: auto ? numbers[3] : 0,
        pph21_manual: auto ? 0 : numbers[3],
        idempotency_key: key,
      }
      const calculation = auto
        ? await callBackend('preview_payroll_tax', payload)
        : { tax: numbers[3], gross: numbers[0] + numbers[1], source: 'Manual; tidak dihitung otomatis', final_period: false }
      setPreview(calculation)
      const net = calculation.gross - numbers[2] - calculation.tax
      if (net <= 0) throw Error('Gaji bersih (termasuk pengembalian bila ada) harus positif.')
      if (calculation.tax > 0 && !taxAccount) throw Error('Pilih akun utang PPh 21 untuk pajak positif.')
      if (calculation.tax < 0 && !refundAccount) throw Error('Pilih akun aset piutang/lebih bayar PPh 21 untuk mencatat pengembalian kepada pegawai.')
      const taxLabel = calculation.tax < 0
        ? `pengembalian ${formatRupiah(-calculation.tax)}`
        : `pemotongan ${formatRupiah(calculation.tax)}`
      const periodLabel = calculation.final_period ? ' · masa pajak terakhir' : ''
      if (!await requestConfirmation({ title: 'Simpan gaji?', description: `Pratinjau PPh 21 ${taxLabel}${periodLabel}. Simpan gaji bulan ${month} sebesar ${formatRupiah(net)} bersih?`, confirmLabel: 'Simpan gaji' })) return
      await callBackend(auto ? 'post_payroll_auto' : 'post_payroll', payload)
      setKey(crypto.randomUUID())
      setPreview(null)
      setMessage('Gaji berhasil dicatat.')
      await load()
    } catch (postError) { setError(postError.message) }
    finally { setBusy(false) }
  }

  async function saveProfile(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    setBusy(true)
    try {
      await callBackend('set_employee_tax_profile', {
        employee_id: employee,
        tax_year: taxYear,
        ptkp,
        start_month: Number(employmentStart),
        end_month: Number(employmentEnd),
        tax_subject_full_year: taxSubjectFullYear,
      })
      setMessage(`Pengaturan pajak karyawan untuk tahun ${taxYear} berhasil disimpan.`)
      await load()
    } catch (saveError) { setError(saveError.message) }
    finally { setBusy(false) }
  }

  const selectedProfile = profiles[employee]
  const currentYearRuns = (history ?? []).filter(row => row.employee_id === employee && row.month.startsWith(String(taxYear)))
  const lastPayrollMonth = currentYearRuns.reduce((last, row) => Math.max(last, Number(row.month.slice(5, 7))), 0)
  const profileLocked = currentYearRuns.length > 0
  const finalPeriodLocked = profileLocked && (!selectedProfile || lastPayrollMonth >= selectedProfile.end_month)
  const profileMatches = profilesYear === taxYear && selectedProfile?.ptkp === ptkp && selectedProfile?.start_month === Number(employmentStart) && selectedProfile?.end_month === Number(employmentEnd) && selectedProfile?.tax_subject_full_year === taxSubjectFullYear
  return <div className="space-y-5">
    <PageHeader dataTour="payroll-page" art eyebrow="Operasional" title="Gaji Karyawan" subtitle="Catat gaji dan hitung PPh 21 berdasarkan masa kerja karyawan." />

    <Workspace aside={<>
    <details className="rounded-2xl border border-blue-100 bg-blue-50 p-3 text-xs text-blue-950" role="note">
      <summary className="cursor-pointer font-semibold text-blue-800">Panduan cakupan PPh 21 otomatis, pegawai masuk/keluar, dan pengembalian</summary>
      <p className="mt-2 leading-relaxed">Hitung otomatis hanya untuk pegawai tetap dengan status pajak yang berlaku sepanjang satu tahun kalender; masa kerja di usaha ini boleh lebih pendek. Atur PTKP (Penghasilan Tidak Kena Pajak), bulan mulai, dan bulan terakhir bekerja, lalu catat gaji secara berurutan. Tarif Efektif Rata-rata (TER) menurut PP 58/2023 dipakai sebelum bulan terakhir; pada bulan terakhir, pajak dihitung ulang sesuai Pasal 17 dan PMK 168/2023. Biaya jabatan paling banyak Rp500.000 per bulan kerja. Untuk PPh 21 biasa (bukan insentif pajak pemerintah/DTP), jika potongan berlebih, pemberi kerja wajib mengembalikan kelebihan dan memberikan bukti potong paling lambat akhir bulan berikutnya setelah masa pajak terakhir. AccuPro hanya mencatat jurnal; aplikasi tidak membayar, menerbitkan bukti potong, menyetor, atau melapor. Aturan DTP berbeda: PMK 105/2025 hanya berlaku bagi pemberi kerja, pegawai, dan bidang usaha yang memenuhi syarat. Pada aturan DTP, kelebihan DTP tidak dikembalikan kepada pegawai; kelebihan yang ditanggung pemberi kerja tidak dapat diminta kembali atau dipakai untuk mengurangi pajak. PMK 6/2026 adalah skema khusus peserta magang lulusan perguruan tinggi, bukan aturan umum PPh 21. Aplikasi belum menghitung atau melaporkan DTP. Penghasilan dari pemberi kerja lain tidak digabung. Jika status pajak hanya berlaku sebagian tahun, PTKP berubah di tahun berjalan, atau perlu koreksi setelah bulan terakhir, hitung secara manual dan minta ahli pajak memeriksanya. Siapkan akun utang PPh 21 dan potongan lain di <Link className="font-semibold underline" to="/journal/accounts">Bagan Akun</Link>.</p>
    </details>
    {ready && (
      <form onSubmit={add} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-bold">Karyawan baru</h2><FormHelp id="payroll-employee" />
        <Input id="employee-name" label="Nama" value={newName} onChange={event => setNewName(event.target.value)} />
        <Button type="submit" disabled={!newName.trim()}>Tambah karyawan</Button>
      </form>
    )}
    {employees.length > 0 && <section className="space-y-2">
      <h2 className="font-bold">Karyawan</h2>
      {employees.map(row => <div key={row.id} className="flex items-center justify-between gap-3 rounded-xl bg-white p-3 text-sm shadow-sm">
        <span className="min-w-0"><strong className="block truncate">{row.name}</strong><span className="text-xs text-slate-500">{row.is_active ? 'Aktif' : 'Nonaktif'}</span></span>
        <button type="button" onClick={() => requestTrash('employee', row.id, row.name, 'Seluruh riwayat gaji, profil PPh 21, dan jurnal terkait karyawan ini ikut dipindahkan sebagai satu kelompok.')} className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:outline-none">Pindahkan ke Sampah</button>
      </div>)}
    </section>}
    </>}>
    {!ready ? <p className="text-sm text-slate-600">Untuk mengelola gaji, buka aplikasi AccuPro di Android.</p> : <>
      <form onSubmit={post} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="font-bold">Catat gaji</h2><FormHelp id="payroll-salary" />
        <Select id="payroll-employee" label="Karyawan" value={employee} onChange={event => setEmployee(event.target.value)}>
          <option value="">Pilih karyawan</option>
          {employees.filter(row => row.is_active).map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
        </Select>

        <div className="space-y-2 rounded-xl bg-blue-50 p-3 text-sm">
          <p>Profil PPh 21 tahun {taxYear}: <strong>{selectedProfile?.ptkp ?? 'belum diatur'}</strong>{selectedProfile ? ` · bulan kerja ${selectedProfile.start_month}–${selectedProfile.end_month} · status pajak ${selectedProfile.tax_subject_full_year ? 'satu tahun penuh' : 'sebagian tahun'}` : ''}</p>
          <Select id="payroll-ptkp" label={`PTKP tahun ${taxYear}`} disabled={profileLoading || profileLocked} value={ptkp} onChange={event => setPTKP(event.target.value)}>
            {['TK/0', 'TK/1', 'TK/2', 'TK/3', 'K/0', 'K/1', 'K/2', 'K/3'].map(value => <option key={value} value={value}>{value}</option>)}
          </Select>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select id="payroll-start-month" label="Bulan mulai bekerja pada tahun ini" disabled={profileLoading || profileLocked} value={employmentStart} onChange={event => setEmploymentStart(event.target.value)}>
              {monthNames.map((name, index) => <option key={name} value={String(index + 1)}>{name}</option>)}
            </Select>
            <Select id="payroll-end-month" label="Bulan terakhir bekerja (atau Desember)" disabled={profileLoading || finalPeriodLocked} value={employmentEnd} onChange={event => setEmploymentEnd(event.target.value)}>
              {monthNames.map((name, index) => index + 1 > lastPayrollMonth || index + 1 === selectedProfile?.end_month ? <option key={name} value={String(index + 1)}>{name}</option> : null)}
            </Select>
          </div>
          <div className="space-y-1">
            <label className="flex cursor-pointer items-start gap-2 text-sm"><Checkbox id="payroll-tax-subject-full-year" disabled={profileLoading || profileLocked} checked={taxSubjectFullYear} onChange={event => setTaxSubjectFullYear(event.target.checked)} /><span>Kewajiban pajak subjektif berlaku satu tahun kalender penuh</span></label>
            <p className="text-xs text-slate-600">Ini bukan lama bekerja. Pegawai yang mulai/berhenti kerja di tengah tahun dapat tetap memilih ini bila status subjek pajaknya memang berlaku sepanjang Januari–Desember. Jika status pajak mulai/berakhir di tengah tahun, jangan gunakan hitung otomatis.</p>
          </div>
          <Button type="button" disabled={!employee || busy || profileLoading || finalPeriodLocked} onClick={saveProfile}>Simpan profil tahun {taxYear}</Button>
          {auto && employee && !taxSubjectFullYear && <p className="text-xs text-amber-800">Hitung otomatis hanya untuk status pajak subjektif satu tahun penuh. Jika status Anda parsial, kosongkan otomatis dan masukkan PPh 21 manual.</p>}
          {auto && employee && taxSubjectFullYear && !profileMatches && <p className="text-xs text-amber-800">Simpan pengaturan PPh 21 tahun {taxYear} sebelum menghitung dan mencatat gaji otomatis.</p>}
        </div>

        <label className="flex cursor-pointer items-start gap-2 text-sm"><Checkbox checked={auto} onChange={event => setAuto(event.target.checked)} /><span>Hitung PPh 21 otomatis (tarif bulanan dan hitung ulang di bulan terakhir)</span></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input id="payroll-month" type="month" label="Periode" value={month} onChange={event => { setMonth(event.target.value); setPreview(null) }} />
          <Input id="payroll-date" type="date" label="Tanggal dibayar" value={date} onChange={event => setDate(event.target.value)} />
          <Input id="payroll-base" type="number" min="0" step="1" label="Gaji pokok (Rp)" value={base} onChange={event => setBase(event.target.value)} />
          <Input id="payroll-allow" type="number" min="0" step="1" label="Tunjangan (Rp)" value={allowance} onChange={event => setAllowance(event.target.value)} />
          <Input id="payroll-deduct" type="number" min="0" step="1" label="Potongan lain (Rp)" value={deduction} onChange={event => setDeduction(event.target.value)} />
          {auto
            ? <Input id="payroll-pension" type="number" min="0" step="1" label="Iuran pensiun karyawan yang memenuhi syarat (Rp)" value={pension} onChange={event => setPension(event.target.value)} />
            : <Input id="payroll-tax" type="number" min="0" step="1" label="PPh 21 yang dimasukkan sendiri" value={tax} onChange={event => setTax(event.target.value)} />}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Select id="payroll-expense" label="Akun beban gaji" value={expense} onChange={event => setExpense(event.target.value)}>
            <option value="">Pilih</option>{accounts.filter(account => account.category === 'EXPENSE').map(account => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}
          </Select>
          <Select id="payroll-cash" label="Kas/bank pembayaran" value={cash} onChange={event => setCash(event.target.value)}>
            <option value="">Pilih</option>{accounts.filter(account => ['1101', '1102'].includes(account.code)).map(account => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}
          </Select>
          <Select id="payroll-tax-account" label="Utang PPh 21 (wajib bila pajak positif)" value={taxAccount} onChange={event => setTaxAccount(event.target.value)}>
            <option value="">Pilih</option>{accounts.filter(account => account.category === 'LIABILITY').map(account => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}
          </Select>
          <Select id="payroll-refund-account" label="Aset piutang/lebih bayar PPh 21 (wajib bila pajak negatif)" value={refundAccount} onChange={event => setRefundAccount(event.target.value)}>
            <option value="">Pilih akun aset khusus</option>{accounts.filter(account => account.category === 'ASSET' && !['1101', '1102'].includes(account.code)).map(account => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}
          </Select>
          {Number(deduction) > 0 && <Select id="payroll-deduct-account" label="Utang potongan lain" value={deductionAccount} onChange={event => setDeductionAccount(event.target.value)}>
            <option value="">Pilih</option>{accounts.filter(account => account.category === 'LIABILITY').map(account => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}
          </Select>}
        </div>
        <Button type="submit" disabled={busy || !employee || !expense || !cash || (Number(deduction) > 0 && !deductionAccount) || (auto && (!taxSubjectFullYear || !selectedProfile?.tax_subject_full_year || !profileMatches || profileLoading))}>Simpan gaji</Button>
      </form>
    </>}
    {preview && <section role="status" className="space-y-1 rounded-xl bg-blue-50 p-3 text-sm">
      <p>Pratinjau PPh 21: {preview.tax < 0 ? `pengembalian ${formatRupiah(-preview.tax)}` : `pemotongan ${formatRupiah(preview.tax)}`} · {preview.source}</p>
      {preview.final_period && <p>Rekonsiliasi masa terakhir · total pajak periode kerja {formatRupiah(preview.annual_tax)}.</p>}
    </section>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{message}</p>}
    {busy && <Skeleton className="h-20 rounded-2xl" />}
    {history && <section className="space-y-2">
      <h2 className="font-bold">Riwayat gaji</h2>
      {history.map(row => <div key={row.id} className="flex flex-col gap-2 rounded-xl bg-white p-3 text-sm shadow-sm sm:flex-row sm:items-start sm:justify-between">
        <div><strong>{row.name} · {row.month}</strong>
          <p className="text-xs text-slate-500">Gaji bersih {formatRupiah(row.net_pay)} · {row.pph21_manual < 0 ? `PPh 21 dikembalikan ${formatRupiah(-row.pph21_manual)}` : `PPh 21 dipotong ${formatRupiah(row.pph21_manual)}`} · jurnal {row.journal_id.slice(0, 8)}</p>
        </div>
        <button type="button" onClick={() => requestTrash('payroll_run', row.id, `${row.name} · ${row.month}`, 'Jurnal gaji dan detail pajak yang terhubung ikut dipindahkan.')} className="shrink-0 self-start rounded-lg px-3 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:outline-none">Pindahkan ke Sampah</button>
      </div>)}
    </section>}
    </Workspace>
    {trashDialog}
    {confirmationDialog}
  </div>
}
