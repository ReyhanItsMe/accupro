/** Konten situs publik (mode build landing). Tanggal dan tautan dijaga oleh tes landing-web. */

export const SITE_NAME = 'AccuPro'
export const SITE_OWNER = 'Prixma Studio'
export const SITE_URL = 'https://accupro.prixmastudio.web.id'
export const LAST_UPDATED = '12 Desember 2026'
export const REPO_URL = 'https://github.com/ReyhanItsMe/accupro'
export const RELEASES_URL = `${REPO_URL}/releases`
/** Selalu mengarah ke rilis terbaru yang sudah dipublikasikan (bukan draft). */
export const LATEST_RELEASE_URL = `${REPO_URL}/releases/latest`
export const ISSUES_URL = `${REPO_URL}/issues/new`

/** Fitur dikelompokkan per area. Setiap item harus sesuai dengan menu di aplikasi. */
export const FEATURE_GROUPS = [
  {
    id: 'pembukuan',
    title: 'Pembukuan',
    text: 'Dari catatan harian sampai tutup buku.',
    items: ['Jurnal dan catat transaksi dengan cepat', 'Buku besar dan riwayat per akun', 'Daftar akun yang bisa diubah', 'Tutup buku per periode dan jurnal penyesuaian', 'Saldo awal dan tahun pembukuan'],
  },
  {
    id: 'laporan',
    title: 'Laporan',
    text: 'Semua laporan memakai catatan yang sama, jadi angkanya selalu cocok.',
    items: ['Neraca saldo dan buku besar', 'Laba rugi, neraca, dan arus kas', 'Perubahan modal dan anggaran', 'Grafik keuangan dan aktivitas catatan', 'Simpan data ke file'],
  },
  {
    id: 'piutang',
    title: 'Piutang, utang, dan kas',
    text: 'Tagihan dan pembayaran langsung tercatat ke kas atau bank.',
    items: ['Invoice (faktur) dan piutang', 'Tagihan dan utang', 'Bayar sebagian', 'Kas, bank, dan pindah dana antar akun', 'Kas kecil dan pencocokan saldo bank'],
  },
  {
    id: 'gaji-pajak',
    title: 'Gaji, pajak, dan aset',
    text: 'Alat bantu untuk menghitung. Bukan layanan resmi Direktorat Jenderal Pajak.',
    items: ['Gaji karyawan tetap dengan PPh 21', 'Hitung PPh final untuk UMKM', 'Aset tetap dan penurunan nilainya', 'Catatan pajak'],
  },
  {
    id: 'kasir',
    title: 'Kasir dan toko',
    text: 'Menu Toko bisa dinyalakan lewat Pengaturan Usaha.',
    items: ['Kasir dengan keranjang belanja, diskon, dan struk', 'Produk, stok, dan peringatan stok hampir habis', 'Shift dan laci kas', 'Pelanggan dan tagihan pelanggan', 'Riwayat transaksi dan laporan kasir'],
  },
  {
    id: 'alat',
    title: 'Alat bantu',
    text: 'Hitungan yang sering dipakai, ada di satu tempat.',
    items: ['Kalkulator, PPN, dan diskon', 'Pembagian keuntungan', 'Ubah satuan', 'Kurs mata uang asing', 'Kalender dan pengingat jatuh tempo', 'Pindai struk'],
  },
  {
    id: 'data',
    title: 'Data dan keamanan',
    text: 'Data Anda tetap di perangkat dan bisa dicadangkan.',
    items: ['Cadangan manual dan otomatis', 'File cadangan .apbak dilindungi kode pemulihan', 'Tempat sampah untuk mengembalikan catatan yang terhapus', 'PIN atau sidik jari, opsional', 'Terkunci otomatis saat dibiarkan', 'Screenshot bisa diblokir di Android'],
  },
]

export const STRENGTHS = [
  ['Tetap jalan tanpa internet', 'Pembukuan, laporan, dan kasir bisa dipakai tanpa internet. Internet hanya dipakai untuk melihat kurs dan mengecek pembaruan.'],
  ['Data tinggal di perangkat', 'AccuPro tidak punya server yang menyimpan data pembukuan Anda. Kami juga tidak menjual data dan tidak memakainya untuk iklan.'],
  ['Gratis 100%, tanpa iklan', 'Semua fitur bisa dipakai. Tidak ada paket berbayar, dan tidak ada iklan di dalam aplikasi.'],
  ['Pembaruan yang dicek dulu', 'Sebelum dipasang, file pembaruan dicek dulu agar cocok dengan file resmi dari GitHub. Cadangan dibuat dulu sebelum unduhan dimulai.'],
  ['Bahasa dan format Indonesia', 'Format rupiah, tanda desimal, dan pemisah angka bisa diatur. Istilah akuntansi memakai bahasa Indonesia.'],
  ['Diuji sebelum rilis', 'Setiap file aplikasi diperiksa dan diuji otomatis sebelum dibagikan.'],
]

export const DEVICE_FACTS = [
  ['Android 6.0 ke atas', 'Bisa dipasang di HP Android versi 6.0 atau lebih baru.'],
  ['32-bit dan 64-bit', 'Satu file untuk HP lama, HP baru, dan emulator.'],
  ['Windows dan Linux', 'Versi komputer ada di halaman rilis.'],
  ['Layar kecil sampai lebar', 'Tampilan menyesuaikan ukuran layar, dari HP sampai komputer.'],
]
