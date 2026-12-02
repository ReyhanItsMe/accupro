/** Bantuan offline: FAQ yang dapat dicari, kategori, dan tautan tindak lanjut. */
import { useState } from 'react'
import { Link } from 'react-router'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { FiBookOpen, FiCloud, FiHelpCircle, FiMessageSquare, FiShield, FiArrowRight, FiChevronDown } from 'react-icons/fi'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Input from '../../components/atoms/Input.jsx'
import InsightCard from '../../components/molecules/InsightCard.jsx'
import { isNative, isRealBackend } from '../../services/capacitorBridge.js'
import { useOnboardingTour } from '../../context/onboardingTourContext.js'

const FAQ = [
  { id: 'journal', group: 'Pembukuan', question: 'Bagaimana membuat jurnal baru?', answer: 'Buka Jurnal Baru dari tombol + atau menu Jurnal. Pilih akun dan isi baris Debit serta Kredit hingga jumlahnya sama, lalu Simpan Jurnal. Jurnal buatan tersimpan pada perangkat ini.' },
  { id: 'double', group: 'Pembukuan', question: 'Mengapa jurnal harus seimbang?', answer: 'Setiap transaksi dicatat pada dua sisi, yaitu Debit dan Kredit. Jumlah keduanya harus sama agar laporan pembukuan tetap seimbang.' },
  { id: 'opening', group: 'Pembukuan', question: 'Bagaimana memasukkan saldo awal?', answer: 'Pilih bulan mulai tahun pembukuan, masukkan saldo uang/barang, utang, dan modal, lalu periksa pratinjau sebelum menyimpan. Saldo awal hanya dapat dimasukkan sekali untuk setiap tahun dan akan terlihat di Buku Besar serta Neraca. Pemindahan saldo ke tahun berikutnya belum otomatis; tutup periode dari menu Jurnal setelah memeriksa angkanya.' },
  { id: 'payroll-tax', group: 'Pembukuan', question: 'Bagaimana PPh 21 otomatis untuk pegawai yang mulai atau berhenti bekerja di tengah tahun?', answer: 'Atur PTKP dan bulan mulai/akhir bekerja. Otomatisasi mendukung masa kerja lebih pendek hanya jika kewajiban pajak subjektif mencakup setahun penuh; status pajak yang hanya sebagian tahun perlu hitung manual dan tinjauan ahli. Posting harus berurutan sejak bulan mulai; bulan akhir memakai rekonsiliasi Pasal 17. Untuk pemotongan biasa, kelebihan wajib dikembalikan beserta bukti potong paling lambat akhir bulan berikutnya setelah masa terakhir. Aplikasi mencatat refund pada jurnal, tetapi tidak membayar, menerbitkan bukti potong, menyetor, atau melaporkan. Ini tidak mencakup DTP: PMK 105/2025 memberi insentif hanya pada kriteria tertentu dan kelebihan PPh 21 DTP tidak dikembalikan ke pegawai atau direstitusi/dikompensasikan bagi pemberi kerja; PMK 6/2026 adalah skema khusus pemagangan lulusan perguruan tinggi. Aplikasi belum menghitung atau melaporkan DTP. Penghasilan pemberi kerja lain juga tidak digabung.' },
  { id: 'tax-umkm', group: 'Pembukuan', question: 'Apa syarat omzet untuk PPh Final UMKM?', answer: 'PP 20/2026 (berlaku 22 April 2026) mempertahankan tarif 0,5% dan batas Rp4,8 miliar. Untuk orang pribadi yang layak, bagian omzet usaha sampai Rp500 juta kumulatif setahun tidak dikenai PPh final, bukan jatah per toko, dan bukan untuk penghasilan pekerjaan bebas. Isi omzet bulanan sebagai total usaha yang memenuhi syarat milik WP ini. Uji kelayakan Rp4,8 miliar memakai peredaran bruto gabungan tahun sebelumnya dari usaha dan pekerjaan bebas, final maupun nonfinal termasuk luar negeri; dalam kondisi tertentu, omzet pasangan/anak belum dewasa dan Perseroan Perorangan yang didirikan WP/pasangan juga digabung. Penggabungan omzet hanya untuk memeriksa kelayakan; pajak tetap dihitung sendiri untuk tiap wajib pajak. Aplikasi hanya menghitung skenario orang pribadi dan tidak mengagregasi sumber itu otomatis; verifikasi jenis penghasilan, pengecualian, peralihan 2026, dan kelayakan. Pembayaran/pelaporan DJP belum terintegrasi.' },
  { id: 'reports', group: 'Laporan', question: 'Dari mana angka Neraca dan Laba Rugi berasal?', answer: 'Laporan memakai jurnal dan daftar akun yang tersimpan di AccuPro. Invoice dan Tagihan yang disimpan otomatis masuk ke jurnal serta menambah piutang atau utang. Pembayaran mengurangi sisa tagihan dan memperbarui kas/bank. Arsip lama yang belum masuk ke jurnal tidak muncul di laporan.' },
  { id: 'cash', group: 'Laporan', question: 'Mengapa transfer Kas–Bank muncul di arus masuk dan keluar?', answer: 'Transfer antardua akun kas tercatat di masing-masing sisi arus; keduanya saling meniadakan pada nilai arus kas bersih.' },
  { id: 'backup', group: 'Data', question: 'Apa saja yang tersimpan dalam cadangan?', answer: 'Cadangan data tambahan menyimpan pilihan aplikasi dan catatan lama yang masih ada di perangkat. Cadangan ini tidak berisi pembukuan utama, seperti daftar akun, jurnal, invoice, dan tagihan yang sudah dicatat. Untuk menyimpan seluruh pembukuan atau memindahkannya ke HP lain, gunakan cadangan pembukuan di Setelan. Kode aktivasi dan foto nota sementara tidak ikut.' },
  { id: 'restore', group: 'Data', question: 'Bagaimana memulihkan cadangan?', answer: 'Buka Setelan → Cadangkan & Pulihkan, pilih jenis cadangan, lalu ikuti petunjuknya. Periksa file yang dipilih sebelum mengganti data saat ini. Cadangan lama versi 0.8–0.9 juga didukung.' },
  { id: 'auto', group: 'Data', question: 'Apakah cadangan otomatis dan penyimpanan online sudah tersedia?', answer: 'Belum. AccuPro belum menyimpan cadangan otomatis atau menyinkronkan data lewat internet. Untuk saat ini, buat dan simpan file cadangan sendiri.' },
  { id: 'login', group: 'Keamanan', question: 'Bagaimana PIN dan sidik jari/wajah menjaga AccuPro?', answer: 'PIN bersifat opsional dan bisa dipakai untuk membuka aplikasi. Jika biometrik diaktifkan, verifikasi sidik jari atau wajah akan muncul otomatis saat AccuPro dibuka kembali setelah terkunci. Pilih “Gunakan PIN” pada layar biometrik jika ingin masuk dengan PIN. Biometrik hanya membuka aplikasi, bukan menyetujui transaksi. Cadangan pembukuan untuk HP lain memiliki kode pemulihan tersendiri; simpan file dan kodenya terpisah. Jangan hapus aplikasi sebelum memastikan cadangan berhasil dibuat dan bisa dipulihkan.' },
  { id: 'offline', group: 'Aplikasi', question: 'Apakah aplikasi bekerja tanpa internet?', answer: 'Pembukuan dan kalkulator dapat dipakai dengan data lokal. Kurs USD/IDR otomatis membutuhkan internet; bila offline pakai cache kurs terakhir atau masukkan kurs manual.' },
  { id: 'scan', group: 'Aplikasi', question: 'Apakah Scan Struk membaca nota otomatis?', answer: 'Belum. Foto hanya dipratinjau sementara; OCR dan lampiran permanen belum tersedia. Salin informasi struk ke Jurnal secara manual.' },
  { id: 'bug', group: 'Aplikasi', question: 'Bagaimana melaporkan masalah?', answer: 'Gunakan halaman Lapor Bug untuk menyusun kronologi. Kamu bisa menyalin/unduh laporan atau membuka halaman issue proyek untuk mengirimkannya sendiri. Tidak ada pengiriman otomatis dari aplikasi.' },
]
const groups = ['Semua', 'Pembukuan', 'Laporan', 'Data', 'Keamanan', 'Aplikasi']
export default function HelpPage() {
  const { startTour, stepCount } = useOnboardingTour()
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('Semua')
  const [open, setOpen] = useState(null)
  const filtered = FAQ.filter(item => (group === 'Semua' || item.group === group) && `${item.question} ${item.answer}`.toLocaleLowerCase('id-ID').includes(query.toLocaleLowerCase('id-ID')))
  return <MotionConfig reducedMotion="user"><div className="space-y-5">
    <PageHeader dataTour="help-page" art eyebrow="Pusat bantuan" title="Ada yang bisa dibantu?" subtitle="Temukan jawaban seputar pembukuan, cadangan data, keamanan, dan fitur AccuPro." />
    <button type="button" onClick={startTour} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2 text-sm font-semibold text-blue-800 shadow-sm transition-colors hover:bg-blue-50"><FiBookOpen aria-hidden /> Mulai panduan fitur ({stepCount} langkah)</button>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <InsightCard icon={FiBookOpen} label="Panduan" value="14 FAQ" detail="Tersedia tanpa internet" tone="blue" />
      <InsightCard icon={FiCloud} label="Penyimpanan" value={isNative() ? 'Di HP' : isRealBackend() ? 'Mode uji' : 'Pratinjau'} detail={isNative() ? 'Cadangan pembukuan tersedia' : 'Data untuk percobaan'} tone="violet" />
      <InsightCard icon={FiShield} label="Status" value={isNative() ? 'Siap di HP' : isRealBackend() ? 'Mode uji' : 'Pratinjau'} detail={isNative() ? 'Bisa digunakan tanpa internet' : isRealBackend() ? 'Untuk pengujian' : 'Belum terhubung ke pembukuan'} tone="amber" />
    </div>
    <section className="space-y-3">
      <div><h2 className="text-base font-bold">Pertanyaan umum</h2><p className="text-xs text-slate-500">Klik pertanyaan untuk melihat penjelasan.</p></div>
      <Input id="faq-search" label="Cari jawaban" value={query} onChange={event => setQuery(event.target.value)} placeholder="Mis. cadangan, jurnal, kurs…" />
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" aria-label="Kategori FAQ">
        {groups.map(item => <button key={item} type="button" onClick={() => setGroup(item)} aria-pressed={group === item} className={`min-h-9 shrink-0 cursor-pointer rounded-full px-3 text-xs font-semibold transition-[background-color,transform] active:scale-95 ${group === item ? 'bg-blue-700 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-blue-50'}`}>{item}</button>)}
      </div>
      <div className="space-y-2">{filtered.map(item => <div key={item.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <button type="button" aria-expanded={open === item.id} aria-controls={`faq-${item.id}`} onClick={() => setOpen(open === item.id ? null : item.id)} className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-slate-800 transition-colors hover:bg-blue-50/70 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none">
          <span className="min-w-0">{item.question}</span><FiChevronDown className={`h-4 w-4 shrink-0 text-blue-600 transition-transform duration-200 ${open === item.id ? 'rotate-180' : ''}`} aria-hidden />
        </button>
        <AnimatePresence initial={false}>{open === item.id && <motion.div id={`faq-${item.id}`} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden"><p className="border-t border-slate-100 px-4 py-3 text-sm leading-relaxed text-slate-600">{item.answer}</p></motion.div>}</AnimatePresence>
      </div>)}
      {filtered.length === 0 && <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center"><FiHelpCircle className="mx-auto h-7 w-7 text-blue-400" aria-hidden /><p className="mt-2 text-sm text-slate-500">Belum ada jawaban yang cocok. Coba kata lain atau laporkan kendala.</p></div>}</div>
    </section>
    <Link to="/help/bug" className="group flex items-center justify-between gap-3 rounded-2xl bg-slate-900 p-4 text-white shadow-lg transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.99]"><span className="flex items-center gap-3"><FiMessageSquare className="h-6 w-6 text-blue-300" aria-hidden /><span><strong className="block text-sm">Masih perlu bantuan?</strong><span className="text-xs text-slate-300">Susun laporan bug atau saran perbaikan.</span></span></span><FiArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden /></Link>
  </div></MotionConfig>
}
