import { Link } from 'react-router'
import { MotionConfig } from 'motion/react'
import { FiArrowRight, FiCheck, FiCheckCircle, FiDownload, FiGlobe, FiRefreshCw, FiShield, FiSmartphone, FiWifiOff } from 'react-icons/fi'
import SiteFrame from './SiteFrame.jsx'
import { Reveal, ScreenGallery, TiltImage } from './LandingVisuals.jsx'
import { DEVICE_FACTS, FEATURE_GROUPS, ISSUES_URL, LAST_UPDATED, LATEST_RELEASE_URL, RELEASES_URL, SITE_NAME, SITE_OWNER, STRENGTHS } from './siteContent.js'

const BTN = 'inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition duration-200 hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600'

const HERO_IMAGE = { src: '/landing/hero-tiga-layar.webp', alt: 'Tiga layar AccuPro: beranda dengan menu cepat, saldo kas, dan buku besar' }

const GALLERY = [
  { src: '/landing/phone-kasir.webp', alt: 'Layar Kasir AccuPro dengan keranjang dan pembayaran', title: 'Kasir', text: 'Keranjang, diskon, dan pembayaran dalam satu layar.' },
  { src: '/landing/phone-statistik.webp', alt: 'Statistik keuangan AccuPro', title: 'Statistik', text: 'Ringkasan keuangan, kasir, stok, dan piutang dalam satu halaman.' },
  { src: '/landing/phone-kalender.webp', alt: 'Kalender AccuPro dengan jurnal harian', title: 'Kalender', text: 'Lihat jurnal per tanggal di setiap bulan.' },
  { src: '/landing/phone-fiskal.webp', alt: 'Pengaturan tahun buku dan saldo awal', title: 'Tahun buku', text: 'Atur awal tahun buku dan saldo awal per akun.' },
  { src: '/landing/phone-pengaturan.webp', alt: 'Menu pengaturan AccuPro', title: 'Pengaturan', text: 'Profil usaha, format rupiah, keamanan, dan pembaruan.' },
]

const STRENGTH_ICONS = [FiWifiOff, FiShield, FiCheck, FiRefreshCw, FiGlobe, FiCheckCircle]
const DEVICE_ICONS = [FiSmartphone, FiCheck, FiGlobe, FiRefreshCw]

const EYEBROW = 'text-[0.8125rem] font-semibold uppercase tracking-[0.12em] text-blue-700'
const H2 = 'text-balance text-[2rem] font-bold leading-[1.15] tracking-[-0.025em] text-slate-950 sm:text-[2.5rem]'
const LEAD = 'text-[1.0625rem] leading-[1.65] text-slate-600 sm:text-lg'
const H3 = 'text-[1.0625rem] font-semibold leading-snug tracking-[-0.01em] text-slate-950'
const BODY = 'text-base leading-[1.65] text-slate-600'

function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-b from-blue-50/80 via-white to-white">
      <img src="/landing/bg-kalender.webp" alt="" aria-hidden="true" className="pointer-events-none absolute -right-20 top-6 hidden w-[34rem] opacity-25 [mask-image:radial-gradient(closest-side,black,transparent)] lg:block" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 sm:py-20 lg:grid-cols-[1.05fr_1fr] lg:py-28">
        <Reveal>
          <h1 className="text-balance text-[2.5rem] font-extrabold leading-[1.05] tracking-[-0.035em] text-slate-950 sm:text-[3.5rem] lg:text-[4.25rem]">
            Pembukuan lengkap, di genggaman Anda.
          </h1>
          <p className={`mt-6 max-w-[32rem] ${LEAD}`}>
            {SITE_NAME} membantu mencatat keuangan usaha Anda, seperti piutang, utang, gaji, pajak, dan kasir. Semua tersimpan di perangkat Anda. Gratis 100%, tanpa iklan, dan tanpa langganan. Data Anda tidak kami kirim ke server.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <a href={LATEST_RELEASE_URL} target="_blank" rel="noreferrer" className={`${BTN} bg-blue-600 text-white shadow-lg shadow-blue-600/30 hover:bg-blue-700`}>
              <FiDownload aria-hidden /> Unduh APK terbaru
            </a>
            <a href="#fitur" className={`${BTN} border border-slate-300 bg-white text-slate-800 hover:border-blue-300 hover:text-blue-700`}>
              Lihat fitur <FiArrowRight aria-hidden />
            </a>
          </div>
          <p className="mt-5 text-sm leading-relaxed text-slate-500">
            Android 6.0 ke atas. Versi Windows dan Linux ada di <a className="font-medium text-blue-700 underline underline-offset-4 hover:text-blue-800" href={RELEASES_URL} target="_blank" rel="noreferrer">halaman rilis</a>.
          </p>
        </Reveal>
        <TiltImage src={HERO_IMAGE.src} alt={HERO_IMAGE.alt} />
      </div>
    </section>
  )
}

function Facts() {
  const facts = [
    ['Gratis 100%', 'Tanpa iklan dan tanpa langganan'],
    ['Satu file', 'Untuk HP lama dan baru'],
    ['Tanpa internet', 'Pembukuan dan kasir tetap jalan'],
    ['Android 6.0+', 'Versi Android minimum'],
  ]
  return (
    <section aria-label="Ringkasan" className="border-b border-slate-200 bg-white">
      <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-x-8 gap-y-8 px-5 py-12 md:grid-cols-4">
        {facts.map(([value, label], i) => (
          <Reveal key={value} delay={i * 0.06}>
            <dt className="text-xl font-bold tracking-[-0.02em] text-slate-950">{value}</dt>
            <dd className="mt-1.5 text-sm leading-relaxed text-slate-600">{label}</dd>
          </Reveal>
        ))}
      </dl>
    </section>
  )
}

function Features() {
  return (
    <section id="fitur" className="mx-auto max-w-6xl px-5 py-20 sm:py-28">
      <Reveal className="max-w-2xl">
        <p className={EYEBROW}>Fitur</p>
        <h2 className={`mt-3 ${H2}`}>Dari catatan harian sampai kasir, dalam satu aplikasi.</h2>
      </Reveal>
      <div className="mt-14 grid gap-x-12 gap-y-14 md:grid-cols-2">
        {FEATURE_GROUPS.map((group, i) => (
          <Reveal key={group.id} delay={(i % 2) * 0.08}>
            <article className="border-t-2 border-blue-600 pt-6">
              <h3 className="text-xl font-semibold tracking-[-0.015em] text-slate-950">{group.title}</h3>
              <p className={`mt-2 ${BODY}`}>{group.text}</p>
              <ul className="mt-5 space-y-2.5">
                {group.items.map(item => (
                  <li key={item} className="flex items-start gap-3 text-base leading-snug text-slate-800">
                    <FiCheck className="mt-1 shrink-0 text-blue-600" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </article>
          </Reveal>
        ))}
      </div>
      <p className="mt-12 text-sm leading-relaxed text-slate-500">Menu Toko (Kasir) bisa dinyalakan di Pengaturan Usaha. Fitur pajak dan gaji hanya alat bantu, bukan layanan resmi Direktorat Jenderal Pajak.</p>
    </section>
  )
}

function Screens() {
  return (
    <section id="layar" className="relative overflow-hidden bg-slate-950 py-20 text-white sm:py-28">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_45%_at_50%_0%,rgba(59,130,246,0.25),transparent_70%)]" />
      <div className="relative mx-auto max-w-6xl px-8 sm:px-10">
        <Reveal className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="max-w-2xl">
            <p className="text-[0.8125rem] font-semibold uppercase tracking-[0.12em] text-sky-300">Tampilan</p>
            <h2 className="mt-3 text-balance text-[2rem] font-bold leading-[1.15] tracking-[-0.025em] sm:text-[2.5rem]">Tampilannya rapi dan mudah dipakai.</h2>
          </div>
          <p className="max-w-sm text-[1.0625rem] leading-[1.65] text-slate-300">Ini tangkapan layar asli dari aplikasinya, bukan gambar rekaan.</p>
        </Reveal>
      </div>
      <div className="relative mx-auto mt-14 max-w-6xl">
        <ScreenGallery items={GALLERY} />
      </div>
    </section>
  )
}

function Strengths() {
  return (
    <section className="mx-auto max-w-6xl px-5 py-20 sm:py-28">
      <Reveal className="max-w-2xl">
        <p className={EYEBROW}>Kelebihan</p>
        <h2 className={`mt-3 ${H2}`}>Data Anda tetap milik Anda.</h2>
      </Reveal>
      <ul className="mt-14 grid gap-x-12 gap-y-10 md:grid-cols-2">
        {STRENGTHS.map(([title, text], i) => {
          const Icon = STRENGTH_ICONS[i]
          return (
            <li key={title}>
              <Reveal delay={(i % 2) * 0.06} className="flex gap-5">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700">
                  <Icon aria-hidden />
                </span>
                <div>
                  <h3 className={H3}>{title}</h3>
                  <p className={`mt-1.5 ${BODY}`}>{text}</p>
                </div>
              </Reveal>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Devices() {
  return (
    <section id="perangkat" className="border-y border-slate-200 bg-slate-50">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 sm:py-28 lg:grid-cols-[1fr_1.1fr] lg:items-center">
        <Reveal>
          <p className={EYEBROW}>Perangkat dan kestabilan</p>
          <h2 className={`mt-3 ${H2}`}>Bisa dipakai di banyak jenis HP dan komputer.</h2>
          <p className={`mt-5 max-w-lg ${LEAD}`}>
            Setiap file aplikasi diperiksa dan diuji otomatis sebelum dibagikan. Saat mengecek pembaruan, file yang diunduh dibandingkan dengan file resmi. Kalau tidak cocok, file itu tidak akan dipasang.
          </p>
        </Reveal>
        <Reveal delay={0.1}>
          <ul className="grid gap-4 sm:grid-cols-2">
            {DEVICE_FACTS.map(([title, text], i) => {
              const Icon = DEVICE_ICONS[i]
              return (
                <li key={title} className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-6">
                  <Icon className="mt-1 shrink-0 text-blue-600" aria-hidden />
                  <div>
                    <p className={H3}>{title}</p>
                    <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-slate-600">{text}</p>
                  </div>
                </li>
              )
            })}
          </ul>
        </Reveal>
      </div>
    </section>
  )
}

function Download() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-blue-700 to-indigo-800 text-white">
      <img src="/landing/bg-kalender.webp" alt="" aria-hidden="true" className="pointer-events-none absolute -left-16 bottom-0 w-80 opacity-20 [mask-image:radial-gradient(closest-side,black,transparent)]" />
      <div className="relative mx-auto flex max-w-6xl flex-col gap-10 px-5 py-20 md:flex-row md:items-center md:justify-between">
        <Reveal className="max-w-2xl">
          <h2 className="text-balance text-[2rem] font-bold leading-[1.15] tracking-[-0.025em] sm:text-[2.5rem]">Pasang AccuPro sekarang. Gratis 100%, tanpa iklan.</h2>
          <p className="mt-5 text-base leading-[1.65] text-blue-100">
            Saat memasang, Android mungkin meminta izin "Pasang aplikasi tidak dikenal". Izin ini diminta oleh browser atau aplikasi file yang Anda pakai untuk membuka file APK. Ini wajar, karena AccuPro dibagikan lewat GitHub, bukan Play Store.
          </p>
        </Reveal>
        <Reveal delay={0.1}>
          <a href={LATEST_RELEASE_URL} target="_blank" rel="noreferrer" className={`${BTN} bg-white text-blue-800 shadow-xl shadow-blue-950/30 hover:bg-blue-50`}>
            <FiDownload aria-hidden /> Unduh APK terbaru
          </a>
        </Reveal>
      </div>
    </section>
  )
}

export function LandingPage() {
  return (
    <MotionConfig reducedMotion="user">
      <SiteFrame>
        <Hero />
        <Facts />
        <Features />
        <Screens />
        <Strengths />
        <Devices />
        <Download />
      </SiteFrame>
    </MotionConfig>
  )
}

function LegalDocument({ title, children }) {
  return (
    <SiteFrame>
      <article className="mx-auto max-w-3xl break-words px-5 py-14">
        <h1 className="text-balance text-[2rem] font-bold leading-[1.15] tracking-[-0.025em] text-slate-950 sm:text-[2.5rem]">{title}</h1>
        <p className="mt-3 text-sm text-slate-500">Terakhir diperbarui: {LAST_UPDATED}</p>
        <div className="mt-10 space-y-9 text-base leading-[1.7] text-slate-700 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-[-0.015em] [&_h2]:text-slate-950 [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:mt-3 [&_ul]:space-y-2">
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
          <li>AccuPro tidak meminta login atau akses ke akun Google.</li>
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
        <h2>Layanan pihak ketiga</h2>
        <ul>
          <li><strong>Kurs mata uang:</strong> aplikasi mengambil kurs dari open.er-api.com. Permintaan ini tidak berisi data pembukuan Anda, tetapi alamat IP perangkat dapat tercatat oleh penyedia tersebut.</li>
          <li><strong>Pemeriksaan pembaruan:</strong> aplikasi membaca daftar rilis publik dari GitHub. Permintaan ini juga tidak berisi data pembukuan Anda, tetapi alamat IP dapat tercatat oleh GitHub.</li>
        </ul>
      </section>

      <section>
        <h2>Izin di Android</h2>
        <ul>
          <li>Notifikasi dan alarm tepat: untuk pengingat jatuh tempo dan pengingat cadangan.</li>
          <li>Penyimpanan: untuk menyimpan dan membuka file ekspor dan cadangan.</li>
          <li>Biometrik: untuk membuka aplikasi, jika Anda mengaktifkannya.</li>
          <li>Internet: untuk kurs dan pemeriksaan pembaruan.</li>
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
