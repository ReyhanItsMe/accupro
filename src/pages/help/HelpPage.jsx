/** Pusat bantuan offline: pertanyaan umum berbahasa sehari-hari dan panduan per form yang bisa dicari. */
import Workspace from '../../components/layout/Workspace.jsx'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { MotionConfig } from 'motion/react'
import { FiBookOpen, FiCloud, FiHelpCircle, FiMessageSquare, FiShield, FiArrowRight, FiChevronDown } from 'react-icons/fi'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Input from '../../components/atoms/Input.jsx'
import InsightCard from '../../components/molecules/InsightCard.jsx'
import { FormHelpPanel } from '../../components/molecules/FormHelp.jsx'
import { isNative, isRealBackend } from '../../services/capacitorBridge.js'
import { useOnboardingTour } from '../../context/onboardingTourContext.js'
import { FORM_HELP, FORM_HELP_AREAS } from './formHelpContent.js'

const FAQ = [
  { id: 'journal', group: 'Pembukuan', question: 'Bagaimana membuat jurnal baru?', answer: 'Buka menu Jurnal, lalu pilih Jurnal Baru. Isi keterangan dan tanggal, pilih akun untuk tiap baris, lalu isi jumlahnya di kolom Debit atau Kredit sampai totalnya sama. Setelah itu simpan. Jurnal yang sudah dibuat tersimpan di HP ini.' },
  { id: 'double', group: 'Pembukuan', question: 'Mengapa jurnal harus seimbang?', answer: 'Setiap transaksi dicatat di dua sisi, yaitu Debit dan Kredit. Total keduanya harus sama supaya laporan keuangan tetap cocok. Jika belum sama, aplikasi akan meminta Anda memeriksa lagi.' },
  { id: 'opening', group: 'Pembukuan', question: 'Bagaimana memasukkan saldo awal?', answer: 'Buka pengaturan Tahun buku, pilih tahun mulai, lalu isi jumlah awal setiap akun, misalnya uang tunai, saldo bank, utang, dan modal. Lihat pratinjau sebelum menyimpan. Saldo awal hanya bisa dimasukkan sekali untuk tiap tahun dan akan terlihat di Buku Besar serta Neraca. Memindahkan saldo ke tahun berikutnya belum otomatis, jadi tutup periode dari menu Jurnal setelah angkanya dicek.' },
  { id: 'payroll-tax', group: 'Pembukuan', question: 'Bagaimana pajak gaji karyawan yang baru masuk atau keluar di tengah tahun?', answer: 'Isi bulan mulai dan bulan terakhir bekerja di data karyawan. Aplikasi membantu menghitung PPh 21 (pajak penghasilan yang dipotong dari gaji) setiap bulan. Jika ada kelebihan potongan, kelebihan itu harus dikembalikan ke karyawan paling lambat akhir bulan berikutnya setelah masa kerja terakhir, lengkap dengan bukti potong. Aplikasi hanya mencatatnya di jurnal. Untuk kasus yang rumit, misalnya karyawan bekerja hanya sebagian tahun atau ada pajak yang ditanggung pemerintah, minta konsultan pajak memeriksanya lebih dulu. Aplikasi belum menghitung pajak yang ditanggung pemerintah, dan penghasilan dari pemberi kerja lain belum digabung otomatis. Aplikasi juga tidak membayar pajak, tidak membuat bukti potong, dan tidak lapor ke kantor pajak.' },
  { id: 'tax-umkm', group: 'Pembukuan', question: 'Bagaimana aturan omzet untuk pajak final 0,5% usaha kecil?', answer: 'Pajak final 0,5% dari omzet berlaku untuk usaha kecil yang memenuhi syarat, dengan batas omzet tahunan sebesar Rp4,8 miliar. Untuk orang pribadi tertentu, omzet sampai Rp500 juta dalam setahun tidak dikenai pajak ini. Aturan ini tidak berlaku untuk penghasilan dari pekerjaan bebas. Saat memeriksa batas Rp4,8 miliar, omzet tahun lalu dari usaha dan pekerjaan bebas, termasuk dari luar negeri, bisa ikut dihitung. Dalam kondisi tertentu, omzet pasangan atau anak yang belum dewasa juga ikut digabung. Penggabungan ini hanya untuk memeriksa kelayakan, dan pajak tetap dihitung sendiri oleh tiap wajib pajak. Aplikasi hanya menghitung skenario orang pribadi dan belum menggabung sumber omzet secara otomatis. Pembayaran dan pelaporan ke kantor pajak belum terhubung dengan aplikasi. Jika ragu, konsultasikan ke konsultan pajak.' },
  { id: 'reports', group: 'Laporan', question: 'Dari mana angka Neraca dan Laba Rugi berasal?', answer: 'Neraca (daftar aset, utang, dan modal) dan Laba Rugi (hasil untung atau rugi) dihitung dari jurnal dan daftar akun di AccuPro. Invoice dan tagihan yang disimpan otomatis masuk ke jurnal dan menambah piutang atau utang. Saat pembayaran dicatat, sisa tagihan berkurang dan saldo kas atau bank ikut berubah. Catatan lama yang belum dipindahkan ke jurnal tidak muncul di laporan.' },
  { id: 'cash', group: 'Laporan', question: 'Mengapa pemindahan uang antara kas dan bank muncul di uang masuk dan uang keluar?', answer: 'Pemindahan dicatat di dua sisi: uang keluar dari satu akun dan masuk ke akun lain. Karena itu, di laporan arus kas, uang masuk dan uang keluar saling meniadakan, sehingga total uang usaha tidak berubah.' },
  { id: 'backup', group: 'Data', question: 'Apa saja yang tersimpan dalam cadangan data tambahan?', answer: 'Cadangan data tambahan menyimpan pengaturan aplikasi dan catatan lama yang masih ada di HP. Cadangan ini tidak berisi pembukuan utama, seperti daftar akun, jurnal, invoice, dan tagihan yang sudah dicatat. Untuk menyimpan seluruh pembukuan atau memindahkannya ke HP lain, gunakan cadangan pembukuan di menu Penyimpanan. Foto struk sementara tidak ikut.' },
  { id: 'restore', group: 'Data', question: 'Bagaimana cara memulihkan cadangan?', answer: 'Buka menu Penyimpanan, pilih jenis cadangan yang mau dipulihkan, pilih filenya (berakhiran .apbak), lalu ikuti petunjuknya. Periksa file yang dipilih sebelum mengganti data yang ada sekarang. Cadangan lama dari versi 0.8 sampai 0.9 juga masih bisa dipulihkan.' },
  { id: 'auto', group: 'Data', question: 'Apakah cadangan otomatis dan simpan di internet sudah tersedia?', answer: 'Belum. AccuPro belum membuat cadangan otomatis dan belum menyimpan data lewat internet. Untuk saat ini, buat file cadangan sendiri dan simpan di tempat yang aman.' },
  { id: 'login', group: 'Keamanan', question: 'Bagaimana PIN, sidik jari, dan wajah menjaga AccuPro?', answer: 'PIN bersifat pilihan dan dipakai untuk membuka aplikasi. Jika sidik jari atau wajah diaktifkan, verifikasi akan muncul otomatis saat AccuPro dibuka lagi setelah terkunci. Pilih "Gunakan PIN" di layar sidik jari bila ingin masuk dengan PIN. Sidik jari dan wajah hanya membuka aplikasi, bukan menyetujui transaksi. File cadangan untuk HP lain memiliki kode pemulihan sendiri, jadi simpan file dan kodenya secara terpisah. Jangan hapus aplikasi sebelum memastikan cadangan sudah dibuat dan bisa dipulihkan.' },
  { id: 'offline', group: 'Aplikasi', question: 'Apakah aplikasi bisa dipakai tanpa internet?', answer: 'Ya, untuk pembukuan dan kalkulator. Kurs USD ke rupiah otomatis membutuhkan internet. Saat tidak ada internet, aplikasi memakai kurs terakhir yang tersimpan, atau Anda bisa memasukkan kurs sendiri.' },
  { id: 'scan', group: 'Aplikasi', question: 'Apakah Scan Struk bisa membaca nota secara otomatis?', answer: 'Belum. Foto struk hanya tampil sementara sebagai pratinjau. Aplikasi belum bisa membaca tulisan di struk, dan foto belum disimpan sebagai lampiran. Salin nominal, tanggal, dan nama toko ke jurnal secara manual.' },
  { id: 'bug', group: 'Aplikasi', question: 'Bagaimana cara melaporkan masalah?', answer: 'Buka halaman Lapor Bug, lalu tulis urutan kejadiannya. Anda bisa menyalin atau mengunduh laporan, atau membuka halaman masalah proyek untuk mengirimkannya sendiri. Aplikasi tidak mengirim laporan secara otomatis.' },
]
const groups = ['Semua', 'Pembukuan', 'Laporan', 'Data', 'Keamanan', 'Aplikasi']
const normalize = text => text.toLocaleLowerCase('id-ID')
const formIdFromHash = hash => (hash.startsWith('#form-') ? hash.slice('#form-'.length) : '')

export default function HelpPage() {
  const { startTour, stepCount } = useOnboardingTour()
  const location = useLocation()
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('Semua')
  const [open, setOpen] = useState(null)
  const [openForm, setOpenForm] = useState(() => formIdFromHash(location.hash))
  const q = normalize(query.trim())
  const filteredFaq = FAQ.filter(item => (group === 'Semua' || item.group === group) && normalize(`${item.question} ${item.answer}`).includes(q))
  const filteredForms = FORM_HELP.filter(item => normalize(`${item.title} ${item.isi} ${item.fungsi} ${item.cara.join(' ')}`).includes(q))
  useEffect(() => {
    const id = formIdFromHash(location.hash)
    if (id) document.getElementById(`form-${id}`)?.scrollIntoView({ block: 'start' })
  }, [location.hash])
  return <MotionConfig reducedMotion="user"><div className="space-y-5">
    <PageHeader dataTour="help-page" art eyebrow="Pusat bantuan" title="Ada yang bisa dibantu?" subtitle="Temukan jawaban untuk pertanyaan umum dan penjelasan setiap form di AccuPro, ditulis dengan bahasa sehari-hari." />
    <Workspace aside={<>
    <div className="space-y-3">
      <InsightCard icon={FiBookOpen} label="Panduan" value={`${FAQ.length} pertanyaan`} detail={`${FORM_HELP.length} form dijelaskan`} tone="blue" />
      <InsightCard icon={FiCloud} label="Penyimpanan" value={isNative() ? 'Di HP' : isRealBackend() ? 'Mode uji' : 'Pratinjau'} detail={isNative() ? 'Cadangan pembukuan tersedia' : 'Data untuk percobaan'} tone="violet" />
      <InsightCard icon={FiShield} label="Status" value={isNative() ? 'Siap di HP' : isRealBackend() ? 'Mode uji' : 'Pratinjau'} detail={isNative() ? 'Bisa digunakan tanpa internet' : isRealBackend() ? 'Untuk pengujian' : 'Belum terhubung ke pembukuan'} tone="amber" />
    </div>
    <Link to="/help/bug" className="group flex items-center justify-between gap-3 rounded-2xl bg-slate-900 p-4 text-white shadow-lg transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.99]"><span className="flex items-center gap-3"><FiMessageSquare className="h-6 w-6 text-blue-300" aria-hidden /><span><strong className="block text-sm">Masih perlu bantuan?</strong><span className="text-xs text-slate-300">Susun laporan bug atau saran perbaikan.</span></span></span><FiArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden /></Link>
    </>}>
    <button type="button" onClick={startTour} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2 text-sm font-semibold text-blue-800 shadow-sm transition-colors hover:bg-blue-50"><FiBookOpen aria-hidden /> Mulai panduan fitur ({stepCount} langkah)</button>
    <Input id="faq-search" label="Cari bantuan" value={query} onChange={event => setQuery(event.target.value)} placeholder="Mis. cadangan, jurnal, gaji, kasir…" />
    <section className="space-y-3">
      <div><h2 className="text-base font-bold">Pertanyaan umum</h2><p className="text-xs text-slate-500">Klik pertanyaan untuk melihat penjelasan.</p></div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" aria-label="Kategori pertanyaan">
        {groups.map(item => <button key={item} type="button" onClick={() => setGroup(item)} aria-pressed={group === item} className={`min-h-9 shrink-0 cursor-pointer rounded-full px-3 text-xs font-semibold transition-[background-color,transform] active:scale-95 ${group === item ? 'bg-blue-700 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-blue-50'}`}>{item}</button>)}
      </div>
      <div className="space-y-2">{filteredFaq.map(item => <div key={item.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <button type="button" aria-expanded={open === item.id} aria-controls={`faq-${item.id}`} onClick={() => setOpen(open === item.id ? null : item.id)} className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-slate-800 transition-colors hover:bg-blue-50/70 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none">
          <span className="min-w-0">{item.question}</span>
          <FiChevronDown aria-hidden className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open === item.id ? 'rotate-180' : ''}`} />
        </button>
        {open === item.id && <div id={`faq-${item.id}`} role="region" className="animate-fade-in border-t border-slate-100 px-4 py-3 text-sm leading-relaxed text-slate-600">{item.answer}</div>}
      </div>)}
      {filteredFaq.length === 0 && <p className="text-sm text-slate-500">Tidak ada pertanyaan umum yang cocok dengan pencarian ini.</p>}
      </div>
    </section>
    <section className="space-y-3">
      <div className="flex items-center gap-2"><FiHelpCircle aria-hidden className="h-5 w-5 text-blue-600" /><div><h2 className="text-base font-bold">Panduan per form</h2><p className="text-xs text-slate-500">Setiap form dijelaskan: apa isinya, cara mengisi, dan fungsinya.</p></div></div>
      {FORM_HELP_AREAS.map(area => {
        const items = filteredForms.filter(item => item.area === area)
        if (items.length === 0) return null
        return <div key={area} className="space-y-2">
          <h3 className="px-1 text-xs font-bold tracking-wider text-slate-500 uppercase">{area}</h3>
          {items.map(item => <div key={item.id} id={`form-${item.id}`} className="scroll-mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <button type="button" aria-expanded={openForm === item.id} aria-controls={`form-panel-${item.id}`} onClick={() => setOpenForm(openForm === item.id ? null : item.id)} className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-slate-800 transition-colors hover:bg-blue-50/70 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none">
              <span className="min-w-0">{item.title}</span>
              <FiChevronDown aria-hidden className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${openForm === item.id ? 'rotate-180' : ''}`} />
            </button>
            {openForm === item.id && <div id={`form-panel-${item.id}`} role="region" aria-label={`Penjelasan ${item.title}`} className="animate-fade-in border-t border-slate-100 px-4 py-3"><FormHelpPanel entry={item} /></div>}
          </div>)}
        </div>
      })}
      {filteredForms.length === 0 && <p className="text-sm text-slate-500">Tidak ada panduan form yang cocok dengan pencarian ini.</p>}
    </section>
    </Workspace>
  </div></MotionConfig>
}
