import { Link } from 'react-router'
import { FiDownload } from 'react-icons/fi'
import SiteFrame from './SiteFrame.jsx'
import { DRIVE_PERMISSIONS_URL, ISSUES_URL, LAST_UPDATED, RELEASES_URL, SITE_NAME, SITE_OWNER } from './siteContent.js'

const FEATURES = [
  ['Jurnal dan laporan', 'Catat jurnal, buku besar, neraca saldo, laba rugi, dan neraca. Laporan membaca data yang sama, jadi tidak ada angka ganda.'],
  ['Piutang, utang, dan invoice', 'Invoice, tagihan, dan pembayaran sebagian langsung tercatat ke jurnal dan kas atau bank.'],
  ['Gaji, pajak, dan aset', 'Payroll PPh 21 pegawai tetap, alat bantu PPh final UMKM, dan penyusutan aset. Ini alat bantu, bukan layanan resmi DJP.'],
  ['Stok, kas, dan bank', 'Stok dan HPP, kas kecil, rekonsiliasi bank, dan transfer antar akun.'],
  ['Cadangan terenkripsi', 'Ekspor .apbak terenkripsi dengan kode pemulihan, cadangan otomatis di perangkat, dan Google Drive opsional.'],
  ['Aman di perangkat', 'PIN dan biometrik opsional. Di Android, data dienkripsi dan kunci disimpan di Android Keystore.'],
]

function Hero() {
  return (
    <section className="border-b border-slate-200 bg-gradient-to-b from-blue-50 to-white">
      <div className="mx-auto max-w-5xl px-5 py-16 sm:py-24">
        <p className="text-sm font-semibold text-blue-700">Aplikasi akuntansi yang bekerja offline</p>
        <h1 className="mt-3 max-w-2xl text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
          Pembukuan lengkap, tetap jalan tanpa internet.
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-600">
          {SITE_NAME} mencatat jurnal, piutang, utang, gaji, dan pajak langsung di perangkat Anda. Gratis, tanpa langganan. Tidak ada server {SITE_NAME} yang menyimpan data pembukuan Anda.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a href={RELEASES_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            <FiDownload aria-hidden /> Unduh APK terbaru
          </a>
          <Link to="/privacy" className="inline-flex items-center rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition hover:border-blue-300 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            Baca kebijakan privasi
          </Link>
        </div>
        <p className="mt-4 text-sm text-slate-500">Saat ini tersedia untuk Android sebagai APK dari halaman rilis.</p>
      </div>
    </section>
  )
}

function Features() {
  return (
    <section id="fitur" className="mx-auto max-w-5xl px-5 py-16">
      <h2 className="text-2xl font-bold tracking-tight">Yang ada di dalamnya</h2>
      <ul className="mt-8 divide-y divide-slate-200 border-y border-slate-200">
        {FEATURES.map(([title, text]) => (
          <li key={title} className="grid gap-2 py-6 sm:grid-cols-[minmax(0,14rem)_1fr] sm:gap-8">
            <h3 className="font-semibold text-slate-900">{title}</h3>
            <p className="leading-relaxed text-slate-600">{text}</p>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-sm text-slate-500">Toko/Kasir masih dalam pengembangan dan belum termasuk dalam rilis ini.</p>
    </section>
  )
}

export function LandingPage() {
  return (
    <SiteFrame>
      <Hero />
      <Features />
    </SiteFrame>
  )
}

function LegalDocument({ title, children }) {
  return (
    <SiteFrame>
      <article className="mx-auto max-w-3xl break-words px-5 py-14">
        <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-slate-500">Terakhir diperbarui: {LAST_UPDATED}</p>
        <div className="mt-8 space-y-8 leading-relaxed text-slate-700 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-slate-900 [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:mt-3 [&_ul]:space-y-2">
          {children}
        </div>
      </article>
    </SiteFrame>
  )
}

export function PrivacyPage() {
  return (
    <LegalDocument title="Kebijakan Privasi AccuPro">
      <section>
        <p>Kebijakan ini menjelaskan data apa yang diproses oleh AccuPro dan untuk apa. Penyedia aplikasi adalah {SITE_OWNER}.</p>
      </section>

      <section>
        <h2>Ringkasan</h2>
        <ul>
          <li>Data pembukuan Anda disimpan di perangkat Anda. AccuPro tidak memiliki server yang menyimpan data pembukuan Anda.</li>
          <li>Akses ke Google hanya diminta jika Anda memilih menghubungkan Google Drive.</li>
          <li>Kami tidak menjual data Anda dan tidak memakainya untuk iklan.</li>
        </ul>
      </section>

      <section>
        <h2>Data yang disimpan di perangkat</h2>
        <p>Data yang Anda masukkan, seperti akun, jurnal, invoice, data pegawai dan gaji, stok, aset, dan catatan pajak, disimpan di penyimpanan aplikasi pada perangkat. Di Android, file database dienkripsi dan kuncinya disimpan di Android Keystore.</p>
        <p>PIN disimpan sebagai hash. Verifikasi biometrik dilakukan oleh sistem perangkat, dan AccuPro tidak menerima data sidik jari atau wajah.</p>
        <p>File cadangan dan ekspor (.apbak) disimpan di lokasi yang Anda pilih. File ini terenkripsi dengan kode pemulihan.</p>
      </section>

      <section>
        <h2>Google Drive (opsional)</h2>
        <ul>
          <li>Fitur ini hanya aktif jika Anda menekan "Hubungkan Google Drive".</li>
          <li>Saat login, AccuPro menerima alamat email dan nama profil akun Google Anda untuk ditampilkan di aplikasi. Data ini disimpan lokal di perangkat.</li>
          <li>AccuPro meminta izin <code className="break-all">https://www.googleapis.com/auth/drive.appdata</code>. Dengan izin ini, AccuPro hanya dapat mengakses folder tersembunyi milik AccuPro di Google Drive Anda. AccuPro tidak membaca atau mengubah file Drive lain.</li>
          <li>File yang diunggah adalah cadangan .apbak yang sudah terenkripsi. Google tidak memegang kode pemulihan, sehingga isi file tidak bisa dibuka tanpa kode itu.</li>
          <li>Anda dapat menghapus file cadangan satu per satu dari menu Cadangan ke Google Drive di aplikasi.</li>
          <li>Memutus koneksi di aplikasi menghapus sesi dan data akun di perangkat, tetapi tidak menghapus file cadangan yang sudah ada di Drive. Anda dapat mencabut akses AccuPro di <a className="text-blue-700 underline" href={DRIVE_PERMISSIONS_URL} target="_blank" rel="noreferrer">pengaturan akun Google</a>.</li>
          <li>Penggunaan informasi yang diterima dari API Google mengikuti Kebijakan Data Pengguna Layanan API Google, termasuk persyaratan Penggunaan Terbatas (Limited Use).</li>
        </ul>
      </section>

      <section>
        <h2>Layanan pihak ketiga</h2>
        <ul>
          <li><strong>Kurs mata uang:</strong> aplikasi mengambil kurs dari open.er-api.com. Permintaan ini tidak berisi data pembukuan Anda, tetapi alamat IP perangkat dapat tercatat oleh penyedia tersebut.</li>
          <li><strong>Pemeriksaan pembaruan:</strong> aplikasi membaca daftar rilis publik dari GitHub. Permintaan ini juga tidak berisi data pembukuan Anda, tetapi alamat IP dapat tercatat oleh GitHub.</li>
          <li><strong>Google:</strong> hanya saat fitur Google Drive Anda gunakan.</li>
        </ul>
      </section>

      <section>
        <h2>Izin di Android</h2>
        <ul>
          <li>Notifikasi dan alarm tepat: untuk pengingat jatuh tempo dan pengingat cadangan.</li>
          <li>Penyimpanan: untuk menyimpan dan membuka file ekspor dan cadangan.</li>
          <li>Biometrik: untuk membuka aplikasi, jika Anda mengaktifkannya.</li>
          <li>Internet: untuk kurs, pemeriksaan pembaruan, dan Google Drive.</li>
        </ul>
      </section>

      <section>
        <h2>Penyimpanan dan penghapusan</h2>
        <p>Data tetap di perangkat sampai Anda menghapusnya. Menghapus aplikasi dari perangkat juga menghapus data lokalnya. Buat cadangan .apbak sebelum menghapus aplikasi atau mengganti perangkat.</p>
      </section>

      <section>
        <h2>Perubahan dan kontak</h2>
        <p>Jika kebijakan ini berubah, tanggal di bagian atas akan diperbarui. Pertanyaan tentang privasi dapat dikirim lewat <a className="text-blue-700 underline" href={ISSUES_URL} target="_blank" rel="noreferrer">GitHub Issues</a>.</p>
      </section>
    </LegalDocument>
  )
}

export function TermsPage() {
  return (
    <LegalDocument title="Ketentuan Layanan AccuPro">
      <section>
        <h2>Penggunaan</h2>
        <p>AccuPro disediakan gratis dan apa adanya untuk pembukuan pribadi dan usaha. Perangkat lunak ini dirilis dengan lisensi MIT. Lihat repositori untuk teks lengkapnya.</p>
      </section>

      <section>
        <h2>Data Anda</h2>
        <p>Anda bertanggung jawab atas data yang dimasukkan dan atas cadangannya. Kami menyarankan membuat cadangan .apbak secara berkala dan menyimpannya di tempat yang aman.</p>
      </section>

      <section>
        <h2>Bukan nasihat profesional</h2>
        <p>Fitur pajak, gaji, dan laporan adalah alat bantu. AccuPro bukan layanan resmi Direktorat Jenderal Pajak dan tidak menyetor, melaporkan, atau menerbitkan bukti potong. Periksa hasilnya dengan konsultan pajak atau akuntan sebelum digunakan.</p>
      </section>

      <section>
        <h2>Batasan tanggung jawab</h2>
        <p>Sejauh diizinkan hukum yang berlaku, {SITE_OWNER} tidak bertanggung jawab atas kerugian yang timbul dari penggunaan atau ketidakmampuan menggunakan aplikasi, termasuk kehilangan data yang belum dicadangkan.</p>
      </section>

      <section>
        <h2>Perubahan dan kontak</h2>
        <p>Ketentuan ini dapat diperbarui. Tanggal di bagian atas menunjukkan versi terakhir. Pertanyaan dapat dikirim lewat <a className="text-blue-700 underline" href={ISSUES_URL} target="_blank" rel="noreferrer">GitHub Issues</a>. Kembali ke <Link className="text-blue-700 underline" to="/">beranda {SITE_NAME}</Link>.</p>
      </section>
    </LegalDocument>
  )
}
