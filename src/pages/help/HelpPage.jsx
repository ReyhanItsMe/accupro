/** Bantuan offline: FAQ yang dapat dicari, kategori, dan tautan tindak lanjut. */
import { useState } from 'react'
import { Link } from 'react-router'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { FiBookOpen, FiCloud, FiHelpCircle, FiMessageSquare, FiShield, FiArrowRight, FiChevronDown } from 'react-icons/fi'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Input from '../../components/atoms/Input.jsx'
import InsightCard from '../../components/molecules/InsightCard.jsx'

const FAQ = [
  { id: 'journal', group: 'Pembukuan', question: 'Bagaimana membuat jurnal baru?', answer: 'Buka Jurnal Baru dari tombol + atau menu Jurnal. Pilih akun dan isi baris Debit serta Kredit hingga jumlahnya sama, lalu Simpan Jurnal. Jurnal buatan tersimpan pada perangkat ini.' },
  { id: 'double', group: 'Pembukuan', question: 'Mengapa jurnal harus seimbang?', answer: 'AccuPro menggunakan pembukuan double-entry. Setiap transaksi memindahkan nilai antara sisi Debit dan Kredit; total kedua sisi harus sama agar laporan akuntansi konsisten.' },
  { id: 'opening', group: 'Pembukuan', question: 'Apakah saldo awal per tahun masuk Neraca?', answer: 'Belum. Saldo awal di Setelan adalah rancangan lokal, belum diposting. Fitur posting dan rollover tahun buku perlu validasi backend Rust agar saldo tidak terhitung dua kali.' },
  { id: 'reports', group: 'Laporan', question: 'Dari mana angka Neraca dan Laba Rugi berasal?', answer: 'Laporan dihitung dari jurnal contoh dan jurnal yang kamu simpan. Neraca kumulatif; Laba Rugi serta Arus Kas bisa difilter menurut bulan. Catatan Invoice/Tagihan tidak otomatis memengaruhi laporan sebelum dicatat sebagai jurnal.' },
  { id: 'cash', group: 'Laporan', question: 'Mengapa transfer Kas–Bank muncul di arus masuk dan keluar?', answer: 'Transfer antardua akun kas tercatat di masing-masing sisi arus; keduanya saling meniadakan pada nilai arus kas bersih.' },
  { id: 'backup', group: 'Data', question: 'Apa yang masuk backup JSON?', answer: 'Backup browser mencakup jurnal buatan, catatan administratif, profil usaha, format, rancangan saldo awal, urutan menu, dan cache kurs. Sesi login, PIN/token, data demo bawaan serta foto struk yang belum tersimpan tidak ikut.' },
  { id: 'restore', group: 'Data', question: 'Bagaimana mengembalikan backup?', answer: 'Buka Setelan → Backup & Restore → Pilih file JSON. Periksa konfirmasi sebelum menimpa data lokal. Backup lama versi 0.8–0.9 juga didukung.' },
  { id: 'auto', group: 'Data', question: 'Apakah auto-backup dan Google Drive sudah aktif?', answer: 'Belum. Pilihan jadwal hanya tersimpan sebagai rencana; akses folder, penjadwal latar, login Google nyata dan sinkronisasi Drive menunggu Rust/Tauri. Jangan mengandalkan halaman ini sebagai cadangan otomatis.' },
  { id: 'login', group: 'Keamanan', question: 'Apakah login demo dan biometrik aman untuk data nyata?', answer: 'Belum. Tombol login membuat sesi demo lokal; PIN, biometrik dan akun server belum tersedia. Hindari memasukkan data sensitif sampai autentikasi dan penyimpanan terenkripsi tersedia.' },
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
      <InsightCard icon={FiBookOpen} label="Panduan" value="12 FAQ" detail="Tersedia offline" tone="blue" />
      <InsightCard icon={FiCloud} label="Penyimpanan" value="Lokal" detail="Backup manual JSON" tone="violet" />
      <InsightCard icon={FiShield} label="Status" value="Mode demo" detail="Native masih disiapkan" tone="amber" />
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
