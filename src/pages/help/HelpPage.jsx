/** Bantuan offline: FAQ yang dapat dicari, kategori, dan tautan tindak lanjut. */
import { useState } from 'react'
import { Link } from 'react-router'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { FiBookOpen, FiCloud, FiHelpCircle, FiMessageSquare, FiShield, FiArrowRight, FiChevronDown } from 'react-icons/fi'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Input from '../../components/atoms/Input.jsx'
import InsightCard from '../../components/molecules/InsightCard.jsx'
import { isNative, isRealBackend } from '../../services/capacitorBridge.js'

const FAQ = [
  { id: 'journal', group: 'Pembukuan', question: 'Bagaimana membuat jurnal baru?', answer: 'Buka Jurnal Baru dari tombol + atau menu Jurnal. Pilih akun dan isi baris Debit serta Kredit hingga jumlahnya sama, lalu Simpan Jurnal. Jurnal buatan tersimpan pada perangkat ini.' },
  { id: 'double', group: 'Pembukuan', question: 'Mengapa jurnal harus seimbang?', answer: 'AccuPro menggunakan pembukuan double-entry. Setiap transaksi memindahkan nilai antara sisi Debit dan Kredit; total kedua sisi harus sama agar laporan akuntansi konsisten.' },
  { id: 'opening', group: 'Pembukuan', question: 'Bagaimana saldo awal masuk ke pembukuan?', answer: 'Atur bulan fiskal, simpan rancangan saldo awal yang seimbang, lalu periksa pratinjau dan konfirmasi. Aplikasi membuat satu jurnal SQLite pada hari pertama bulan fiskal; hanya akun aset, kewajiban, dan ekuitas yang diperbolehkan. Posting satu kali per tahun dan masuk ke Buku Besar serta Neraca. Pemindahan otomatis antar-tahun belum tersedia; tutup periode dari menu Jurnal setelah memeriksa pratinjau.' },
  { id: 'payroll-tax', group: 'Pembukuan', question: 'Bagaimana PPh 21 otomatis untuk pegawai yang mulai atau berhenti bekerja di tengah tahun?', answer: 'Atur PTKP dan bulan mulai/akhir bekerja. Otomatisasi mendukung masa kerja lebih pendek hanya jika kewajiban pajak subjektif mencakup setahun penuh; status pajak yang hanya sebagian tahun perlu hitung manual dan tinjauan ahli. Posting harus berurutan sejak bulan mulai; bulan akhir memakai rekonsiliasi Pasal 17. Untuk pemotongan biasa, kelebihan wajib dikembalikan beserta bukti potong paling lambat akhir bulan berikutnya setelah masa terakhir. Aplikasi mencatat refund pada jurnal, tetapi tidak membayar, menerbitkan bukti potong, menyetor, atau melaporkan. Ini tidak mencakup DTP: PMK 105/2025 memberi insentif hanya pada kriteria tertentu dan kelebihan PPh 21 DTP tidak dikembalikan ke pegawai atau direstitusi/dikompensasikan bagi pemberi kerja; PMK 6/2026 adalah skema khusus pemagangan lulusan perguruan tinggi. Aplikasi belum menghitung atau melaporkan DTP. Penghasilan pemberi kerja lain juga tidak digabung.' },
  { id: 'tax-umkm', group: 'Pembukuan', question: 'Apa syarat omzet untuk PPh Final UMKM?', answer: 'PP 20/2026 (berlaku 22 April 2026) mempertahankan tarif 0,5% dan batas Rp4,8 miliar. Untuk orang pribadi yang layak, bagian omzet usaha sampai Rp500 juta kumulatif setahun tidak dikenai PPh final—bukan jatah per toko, dan bukan untuk penghasilan pekerjaan bebas. Isi omzet bulanan sebagai total usaha yang memenuhi syarat milik WP ini. Uji kelayakan Rp4,8 miliar memakai peredaran bruto gabungan tahun sebelumnya dari usaha dan pekerjaan bebas, final maupun nonfinal termasuk luar negeri; dalam kondisi tertentu, omzet pasangan/anak belum dewasa dan Perseroan Perorangan yang didirikan WP/pasangan juga digabung. Agregasi hanya menguji kelayakan, bukan penghitungan pajak gabungan. Aplikasi hanya menghitung skenario orang pribadi dan tidak mengagregasi sumber itu otomatis; verifikasi jenis penghasilan, pengecualian, peralihan 2026, dan kelayakan. Pembayaran/pelaporan DJP belum terintegrasi.' },
  { id: 'reports', group: 'Laporan', question: 'Dari mana angka Neraca dan Laba Rugi berasal?', answer: 'Laporan dihitung dari jurnal dan akun yang sama di SQLite. Invoice/Tagihan pada menu utama otomatis membuat jurnal dan item piutang/utang; pembayaran mengurangi item dan mengubah kas/bank. Arsip browser lama yang belum diposting tidak mengubah laporan.' },
  { id: 'cash', group: 'Laporan', question: 'Mengapa transfer Kas–Bank muncul di arus masuk dan keluar?', answer: 'Transfer antardua akun kas tercatat di masing-masing sisi arus; keduanya saling meniadakan pada nilai arus kas bersih.' },
  { id: 'backup', group: 'Data', question: 'Apa yang masuk backup JSON?', answer: 'Backup JSON browser mencakup jurnal demo/localStorage, preferensi dan arsip browser lama. Data pembukuan Go SQLite serta invoice/utang yang sudah diposting tidak ikut; gunakan Backup SQLite atau .apbak untuk pembukuan. Token lisensi dan foto struk sementara tidak ikut.' },
  { id: 'restore', group: 'Data', question: 'Bagaimana mengembalikan backup?', answer: 'Buka Setelan → Backup & Restore → Pilih file JSON. Periksa konfirmasi sebelum menimpa data lokal. Backup lama versi 0.8–0.9 juga didukung.' },
  { id: 'auto', group: 'Data', question: 'Apakah auto-backup dan cloud sudah aktif?', answer: 'Belum. Pilihan jadwal hanya tersimpan sebagai rencana; akses folder, penjadwal latar, sinkronisasi cloud tidak tersedia. Jangan mengandalkan halaman ini sebagai cadangan otomatis.' },
  { id: 'login', group: 'Keamanan', question: 'Bagaimana PIN, biometrik, dan enkripsi melindungi data?', answer: 'PIN opsional memakai hash dan pembatasan percobaan untuk mengunci akses UI. Biometrik Android memakai BiometricPrompt kuat dengan operasi kunci Android Keystore per-pemakaian; PIN tetap fallback. Biometrik saat ini hanya membuka gate aplikasi, bukan mengonfirmasi aksi sensitif. PIN/biometrik bukan kunci enkripsi database. Di Android, file SQLite dan backup lokal dienkripsi dengan kunci perangkat terpisah; ekspor portabel .apbak memakai kode pemulihan sendiri. Simpan kode itu terpisah. Jangan menghapus data aplikasi tanpa menguji restore.' },
  { id: 'offline', group: 'Aplikasi', question: 'Apakah aplikasi bekerja tanpa internet?', answer: 'Pembukuan dan kalkulator dapat dipakai dengan data lokal. Kurs USD/IDR otomatis membutuhkan internet; bila offline pakai cache kurs terakhir atau masukkan kurs manual.' },
  { id: 'scan', group: 'Aplikasi', question: 'Apakah Scan Struk membaca nota otomatis?', answer: 'Belum. Foto hanya dipratinjau sementara; OCR dan lampiran permanen belum tersedia. Salin informasi struk ke Jurnal secara manual.' },
  { id: 'bug', group: 'Aplikasi', question: 'Bagaimana melaporkan masalah?', answer: 'Gunakan halaman Lapor Bug untuk menyusun kronologi. Kamu bisa menyalin/unduh laporan atau membuka halaman issue proyek untuk mengirimkannya sendiri. Tidak ada pengiriman otomatis dari aplikasi.' },
]
const groups = ['Semua', 'Pembukuan', 'Laporan', 'Data', 'Keamanan', 'Aplikasi']
export default function HelpPage() {
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('Semua')
  const [open, setOpen] = useState(null)
  const filtered = FAQ.filter(item => (group === 'Semua' || item.group === group) && `${item.question} ${item.answer}`.toLocaleLowerCase('id-ID').includes(query.toLocaleLowerCase('id-ID')))
  return <MotionConfig reducedMotion="user"><div className="space-y-5">
    <PageHeader art eyebrow="Pusat bantuan" title="Ada yang bisa dibantu?" subtitle="Temukan jawaban cepat seputar pembukuan, backup, keamanan, dan fitur AccuPro." />
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <InsightCard icon={FiBookOpen} label="Panduan" value="14 FAQ" detail="Tersedia offline" tone="blue" />
      <InsightCard icon={FiCloud} label="Penyimpanan" value={isNative() ? 'SQLite' : isRealBackend() ? 'Go dev' : 'Browser'} detail={isNative() ? 'Backup .apbak terenkripsi' : 'Data demo lokal'} tone="violet" />
      <InsightCard icon={FiShield} label="Status" value={isNative() ? 'Android' : isRealBackend() ? 'Go dev' : 'Demo browser'} detail={isNative() ? 'Offline setelah aktivasi' : isRealBackend() ? 'Vite proxy ke Go' : 'Backend belum tersambung'} tone="amber" />
    </div>
    <section className="space-y-3">
      <div><h2 className="text-base font-bold">Pertanyaan umum</h2><p className="text-xs text-slate-500">Klik pertanyaan untuk melihat penjelasan.</p></div>
      <Input id="faq-search" label="Cari jawaban" value={query} onChange={event => setQuery(event.target.value)} placeholder="Mis. backup, jurnal, kurs…" />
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
