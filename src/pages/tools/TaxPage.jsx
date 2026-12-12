import Workspace from '../../components/layout/Workspace.jsx'
import { useCallback, useEffect, useState } from 'react'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { formatRupiah } from '../../utils/formatters.js'
import { useTrashRecord } from '../../hooks/useTrashRecord.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import Button from '../../components/atoms/Button.jsx'
import Checkbox from '../../components/atoms/Checkbox.jsx'
import useConfirmDialog from '../../hooks/useConfirmDialog.jsx'
import FormHelp from '../../components/molecules/FormHelp.jsx'

const localToday = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }
export default function TaxPage() {
  const [settings, setSettings] = useState(null), [accounts, setAccounts] = useState([]), [history, setHistory] = useState([])
  const [profile, setProfile] = useState({ taxpayer_type: 'orang pribadi', prior_year_turnover: '', first_registered_year: '', tax_year: Number(localToday().slice(0, 4)), eligible: false })
  const [month, setMonth] = useState(() => localToday().slice(0, 7)), [turnover, setTurnover] = useState(''), [date, setDate] = useState(localToday)
  const [expense, setExpense] = useState(''), [liability, setLiability] = useState(''), [preview, setPreview] = useState(null)
  const [key, setKey] = useState(() => crypto.randomUUID()), [error, setError] = useState(''), [message, setMessage] = useState(''), [busy, setBusy] = useState(false)
  const load = useCallback(async () => {
    if (!isRealBackend()) return
    try {
      const [s, a, h] = await Promise.all([callBackend('get_umkm_settings'), callBackend('get_accounts'), callBackend('get_umkm_history')])
      setSettings(s); setAccounts(a.filter(x => x.is_active)); setHistory(h)
      setProfile({ ...s.business, prior_year_turnover: s.business.prior_year_turnover ?? '', first_registered_year: s.business.first_registered_year ?? '', tax_year: s.business.tax_year ?? Number(localToday().slice(0, 4)) })
    } catch (e) { setError(e.message) }
  }, [])
  const { requestTrash, trashDialog } = useTrashRecord(load)
  useEffect(() => { void Promise.resolve().then(load) }, [load])
  const amount = Number(turnover)
  const { requestConfirmation, confirmationDialog } = useConfirmDialog()
  async function saveProfile(e) {
    e.preventDefault(); setError(''); setBusy(true)
    try {
      if (profile.prior_year_turnover === '' || !Number.isSafeInteger(Number(profile.prior_year_turnover)) || Number(profile.prior_year_turnover) < 0) throw Error('Isi omzet gabungan tahun lalu dengan bilangan rupiah tidak negatif.')
      await callBackend('save_tax_business', { taxpayer_type: profile.taxpayer_type, prior_year_turnover: Number(profile.prior_year_turnover), first_registered_year: profile.first_registered_year === '' ? null : Number(profile.first_registered_year), tax_year: Number(profile.tax_year), eligible: profile.eligible })
      setMessage('Pengaturan pajak berhasil disimpan.'); await load()
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  async function calculate(e) {
    e.preventDefault(); setError(''); setMessage(''); setPreview(null)
    if (turnover === '' || !Number.isSafeInteger(amount) || amount < 0) { setError('Omzet harus bilangan rupiah tidak negatif.'); return }
    setBusy(true)
    try { setPreview(await callBackend('preview_umkm', { month, turnover: amount })) } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  async function post() {
    if (!preview || preview.month !== month || preview.turnover !== amount) return
    if (!await requestConfirmation({ title: 'Simpan omzet & PPh final?', description: `Simpan omzet ${month} sebesar ${formatRupiah(amount)} dan PPh final ${formatRupiah(preview.tax)}?${preview.tax === 0 ? ' Tidak ada jurnal pajak karena nilainya nol.' : ''}`, confirmLabel: 'Simpan omzet & pajak' })) return
    setBusy(true); setError('')
    try {
      await callBackend('post_umkm', { month, turnover: amount, transaction_date: date, expense_account_id: expense, liability_account_id: liability, idempotency_key: key })
      setKey(crypto.randomUUID()); setPreview(null); setMessage('Omzet dan pajak tersimpan; cek riwayat dan jurnal.'); await load()
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return <div className="space-y-5"><PageHeader dataTour="tax-page" art eyebrow="Pajak" title="PPh Final UMKM" subtitle="Hitung pajak final orang pribadi dari omzet usaha selama satu tahun." />
    {!isRealBackend() && <p role="alert">Untuk menyimpan pengaturan pajak, buka aplikasi AccuPro di Android.</p>}
    <Workspace aside={<>
    <details className="rounded-2xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-950" role="note"><summary className="cursor-pointer font-semibold text-blue-800">Petunjuk omzet, kelayakan fasilitas, dan batas integrasi</summary><p className="mt-2 leading-relaxed">Catat <strong>peredaran bruto/omzet usaha yang memenuhi syarat, bukan laba</strong>, tiap bulan sejak Januari (boleh Rp0). PP 20/2026 berlaku 22 April 2026: tarif 0,5% dan batas Rp4,8 miliar tetap; untuk wajib pajak orang pribadi yang memenuhi syarat, bagian omzet usaha sampai Rp500 juta kumulatif setahun tidak dikenai PPh final, bukan jatah per toko. Isi omzet bulanan sebagai total usaha yang memenuhi syarat milik WP ini; fasilitas Rp500 juta tidak berlaku untuk penghasilan pekerjaan bebas atau badan. Untuk uji kelayakan Rp4,8 miliar, masukkan peredaran bruto gabungan tahun pajak sebelumnya dari usaha dan pekerjaan bebas (final maupun nonfinal, termasuk luar negeri), sebelum potongan; dalam keadaan tertentu penggabungan juga mencakup pasangan/anak belum dewasa dan Perseroan Perorangan yang didirikan WP/pasangan. Penggabungan omzet hanya untuk memeriksa kelayakan, bukan untuk menghitung pajak semua pihak sekaligus. AccuPro tidak mengumpulkan atau menjumlahkan sumber omzet itu secara otomatis; masukkan total yang sudah diperiksa. Pastikan juga jenis penghasilan, pengecualian, pilihan tarif umum, dan aturan peralihan 2026 sudah benar. Hasil ini bukan penetapan DJP. AccuPro hanya mencatat perkiraan utang pajak, bukan transaksi penjualan. Pembayaran pajak dan pelaporan ke DJP belum tersedia.</p></details>
    {settings && <form onSubmit={saveProfile} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm"><h2 className="font-bold">Pengaturan wajib pajak</h2><FormHelp id="tax-settings" />
      <Select id="wp-type" label="Jenis wajib pajak" value={profile.taxpayer_type} onChange={e => setProfile({ ...profile, taxpayer_type: e.target.value })}><option value="orang pribadi">Orang pribadi</option></Select>
      <Input id="wp-year" label="Tahun pajak yang akan dihitung" type="number" min="2022" max="2027" value={profile.tax_year} onChange={e => setProfile({ ...profile, tax_year: e.target.value })} />
      <Input id="wp-prior" label="Omzet bruto gabungan tahun pajak sebelumnya (Rp)" type="number" min="0" step="1" value={profile.prior_year_turnover} onChange={e => setProfile({ ...profile, prior_year_turnover: e.target.value })} />
      <p className="-mt-2 text-xs text-slate-600">Gunakan peredaran bruto agregat untuk uji batas Rp4,8 miliar, bukan laba. Menurut aturan, sumber tertentu dari usaha/pekerjaan bebas, luar negeri, pasangan, dan perseroan perorangan perlu ikut diperhitungkan; masukkan total yang sudah diverifikasi.</p>
      <Input id="wp-registered" label="Tahun terdaftar (untuk aturan historis 7 tahun)" type="number" min="1900" max="2026" value={profile.first_registered_year} onChange={e => setProfile({ ...profile, first_registered_year: e.target.value })} />
      <label className="flex cursor-pointer items-start gap-2 text-sm"><Checkbox checked={profile.eligible} onChange={e => setProfile({ ...profile, eligible: e.target.checked })} /><span>Saya sudah memeriksa jenis usaha, pengecualian pekerjaan bebas, agregasi omzet bruto, pilihan tarif umum, dan kelayakan fasilitas.</span></label>
      <Button disabled={busy || history.some(r => r.month.startsWith(String(profile.tax_year)))}>Simpan pengaturan pajak</Button>{history.some(r => r.month.startsWith(String(profile.tax_year))) && <p className="text-xs text-amber-700">Pengaturan tahun ini terkunci setelah omzet dicatat. Atur tahun berikutnya sebelum mencatat omzet Januari.</p>}
      <div className="space-y-1 text-xs text-slate-600">{settings.rules.map(r => <p key={r.id}>{r.berlaku_mulai} · tarif {r.rate_bps / 100}% · bebas {formatRupiah(r.exempt_amount)} · batas {formatRupiah(r.turnover_limit)} · {r.facility_years ? `${r.facility_years} tahun historis` : 'tanpa batas waktu untuk orang pribadi'} · sumber: {r.sumber}</p>)}</div>
    </form>}
    </>}>
    <form onSubmit={calculate} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm"><h2 className="font-bold">Omzet bulanan · periksa sebelum menyimpan</h2><FormHelp id="tax-monthly" /><div className="grid gap-3 sm:grid-cols-2">
      <Input id="umkm-month" label="Periode" type="month" value={month} onChange={e => { setMonth(e.target.value); setPreview(null) }} />
      <Input id="umkm-turnover" label="Omzet bruto bulan ini (Rp)" type="number" min="0" step="1" value={turnover} onChange={e => { setTurnover(e.target.value); setPreview(null) }} />
      <Input id="umkm-date" label="Tanggal pencatatan pajak (dalam bulan yang sama)" type="date" value={date} onChange={e => setDate(e.target.value)} />
      <Select id="umkm-expense" label="Akun beban PPh final" value={expense} onChange={e => setExpense(e.target.value)}><option value="">Pilih akun beban</option>{accounts.filter(a => a.category === 'EXPENSE').map(a => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</Select>
      <Select id="umkm-liability" label="Akun utang pajak" value={liability} onChange={e => setLiability(e.target.value)}><option value="">Pilih akun kewajiban</option>{accounts.filter(a => a.category === 'LIABILITY').map(a => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</Select>
    </div><Button disabled={busy}>Hitung pratinjau</Button></form>
    {preview && <section className="space-y-2 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm"><h2 className="font-bold">Pratinjau {preview.month}</h2><p>Sebelumnya {formatRupiah(preview.previous)} + bulan ini {formatRupiah(preview.turnover)} = kumulatif {formatRupiah(preview.cumulative)}.</p><p>Bagian kena pajak {formatRupiah(preview.taxable)} · PPh final {formatRupiah(preview.tax)}.</p>{preview.warning && <p role="alert" className="font-semibold text-amber-800">{preview.warning}</p>}<Button disabled={busy || (preview.tax > 0 && (!expense || !liability)) || !date.startsWith(month)} onClick={post}>Simpan omzet & pajak</Button></section>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-700">{error}</p>}{message && <p role="status" className="rounded-xl bg-green-50 p-3 text-green-700">{message}</p>}
    <section className="space-y-2"><h2 className="font-bold">Riwayat omzet dan PPh</h2>{history.map(r => <div key={r.id || r.month} className="flex flex-col gap-2 rounded-xl bg-white p-3 text-sm shadow-sm sm:flex-row sm:items-center sm:justify-between"><div>{r.month} · omzet {formatRupiah(r.turnover)} · kena pajak {formatRupiah(r.taxable)} · PPh {formatRupiah(r.tax)} {r.journal_id ? `· jurnal ${r.journal_id.slice(0, 8)}` : '· tidak ada jurnal (pajak nol)'}</div><button type="button" onClick={() => requestTrash('umkm_turnover', r.id, `Omzet dan PPh · ${r.month}`, 'Riwayat omzet, perhitungan pajak, dan jurnal akrual bila ada dipindahkan bersama.')} className="self-start rounded-lg px-3 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:outline-none">Pindahkan ke Sampah</button></div>)}</section>
    </Workspace>
    {trashDialog}
    {confirmationDialog}
  </div>
}
