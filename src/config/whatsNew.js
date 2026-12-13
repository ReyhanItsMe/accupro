/** Ringkasan singkat per versi untuk "Apa yang baru". Ditampilkan sekali setelah versi berganti. */
export const WHATS_NEW = Object.freeze({
  '1.18.4': Object.freeze([
    'Halaman utama GitHub (README) ditulis ulang dengan bahasa yang lebih sederhana.',
    'Bagian status dan batasan dibuat jelas: mana yang sudah diuji dan mana yang belum.',
    'Tidak ada perubahan fitur di aplikasi pada versi ini.',
  ]),
  '1.18.3': Object.freeze([
    'Teks situs publik dibuat lebih sederhana dan mudah dipahami orang awam.',
    'Istilah teknis seperti sidik SHA-256 dan lint diganti dengan kalimat biasa.',
    'Tidak ada perubahan fitur di aplikasi pada versi ini.',
  ]),
  '1.18.2': Object.freeze([
    'Situs publik dirapikan: tipografi lebih tegas dan bagian Tampilan kini gelap dengan judul dua kolom.',
    'Tag "Tetap jalan tanpa internet" di bagian atas situs dihapus.',
    'Tidak ada perubahan fitur di aplikasi pada versi ini.',
  ]),
  '1.18.1': Object.freeze([
    'Galeri layar: di HP tetap geser samping, dan di desktop tampil dalam grid yang turun ke bawah.',
    'Foto utama situs memakai tiga layar baru dengan sudut membulat, dan bingkai ponsel di galeri dibuat lebih kecil.',
    'Tidak ada perubahan fitur di aplikasi pada versi ini.',
  ]),
  '1.18.0': Object.freeze([
    'Situs AccuPro kini menegaskan: gratis 100% dan tanpa iklan.',
    'Tampilan utama situs memakai foto tiga layar yang baru, dan galeri layar lebih lega di HP.',
    'Tidak ada perubahan fitur di aplikasi pada versi ini.',
  ]),
  '1.17.14': Object.freeze([
    'Situs publik AccuPro dirombak: fitur lengkap, tampilan layar, dan tombol unduh APK terbaru.',
    'Tombol unduh APK selalu mengarah ke rilis terbaru di GitHub.',
    'Pratinjau situs bisa dicek dengan npm run dev:web di port 8000.',
  ]),
  '1.17.13': Object.freeze([
    'Pembaruan di Android bisa diunduh dan dipasang langsung dari aplikasi.',
    'Pembaruan hanya dipasang jika file cocok dengan sidik resmi dari GitHub.',
    'Perbaikan: tombol "Cadangkan data lalu unduh" tidak lagi gagal dengan "Failed to fetch".',
  ]),
  '1.17.12': Object.freeze([
    'Build rilis tidak berubah. Varian debug-log dihapus dari kode dan dari CI.',
    'Pembersihan: tes dan kode Google Drive yang masih tertinggal dihapus.',
    'Aplikasi di HP tidak berubah.',
  ]),
  '1.17.11': Object.freeze([
    'Cadangan ke Google Drive dihapus. Aplikasi tidak lagi meminta login atau akses ke akun Google.',
    'Cadangan lokal otomatis dan file .apbak untuk pindah HP tetap ada seperti biasa.',
    'Data di perangkat tidak berubah. Cadangan yang sudah ada di Google Drive tetap ada di akun Anda.',
  ]),
  '1.17.10': Object.freeze([
    'Perbaikan CI untuk build debug-log: APK-nya sekarang diunggah sebagai artifact dengan nama yang benar.',
    'Build rilis tidak berubah.',
    'Pemasangan di HP tetap sama. APK debug-log tetap menimpa rilis tanpa uninstall.',
  ]),
  '1.17.9': Object.freeze([
    'Log debug sekarang punya kode akses per sesi. Kodenya tampil di notifikasi AccuPro.',
    'Ada varian debug-log yang bisa menimpa APK rilis tanpa uninstall. Data tetap ada.',
    'Varian debug-log hanya dibuat lewat CI secara manual. Build rilis tidak berubah.',
  ]),
  '1.17.8': Object.freeze([
    'Versi debug untuk developer: APK yang debuggable mengirim log aplikasi ke 127.0.0.1:8765, bisa dibaca dari Termux.',
    'Log mencakup console, error JavaScript, dan promise yang gagal. Token dan PIN disensor sebelum dikirim.',
    'Build release tidak membuka port dan tidak mengubah perilaku aplikasi.',
  ]),
  '1.17.7': Object.freeze([
    'Tombol "Hubungkan Google Drive" tidak lagi macet di "Memproses…". Jika layanan Google tidak merespons, pesan akan muncul setelah 20 detik.',
    'Status "Menyiapkan login Google…" sekarang langsung tampil saat tombol ditekan.',
    'Jika masih macet, tutup aplikasi, buka lagi, lalu coba hubungkan kembali.',
  ]),
  '1.17.6': Object.freeze([
    'Keamanan punya pengaturan "Blokir screenshot". Aktif secara default seperti sebelumnya.',
    'Matikan pengaturan itu untuk mengambil screenshot laporan. Saat dimatikan, AccuPro menampilkan peringatan.',
    'Pengaturan berlaku di Android. Di browser dan desktop bagian ini tidak ditampilkan.',
  ]),
  '1.17.5': Object.freeze([
    'Pindah halaman sekarang selalu mulai dari atas layar.',
    'Tombol Edit atau Ubah menggulir ke form jika form itu ada di bawah dan belum terlihat.',
    'Panel "Apa isi dan cara mengisi form ini?" tampil di bawah judul, tidak lagi di samping.',
  ]),
  '1.17.4': Object.freeze([
    'Situs publik untuk Vercel: beranda, Kebijakan Privasi, dan Ketentuan Layanan di satu repositori.',
    'Build landing (npm run build:landing) hanya memuat situs publik, sehingga aplikasi tidak ikut dibundel di Vercel.',
    'Build APK, desktop, dan npm run dev tidak berubah.',
  ]),
  '1.17.3': Object.freeze([
    'Google Drive bisa dicoba di browser saat pengembangan (npm run dev), sebelum build APK.',
    'Login Google di browser memakai jendela Google. Origin halaman harus terdaftar di Google Cloud.',
    'Build produksi dan Electron tidak membuka jalur login Google di browser.',
  ]),
  '1.17.2': Object.freeze([
    'Hubungkan Google Drive sekarang menampilkan status "Menyiapkan login" dan "Membuka pilihan akun" di dekat tombol, dan pesan error jika gagal.',
    'Login Google Drive tidak lagi menggantung. Jika tidak ada respons dalam 2 menit, proses dihentikan dengan pesan yang jelas.',
    'Login Google Drive meminta izin akses Drive pada token, sehingga unggah cadangan tidak ditolak karena izin kurang.',
  ]),
  '1.17.1': Object.freeze([
    'Google Drive di APK rilis sekarang membaca konfigurasi dari pengaturan build. Sebelumnya bagian Drive selalu menampilkan "belum dikonfigurasi".',
    'Build Android lebih tahan saat server Maven membatasi permintaan (429).',
    'Admin WhatsApp di APK rilis ikut dari pengaturan build yang sama.',
  ]),
  '1.17.0': Object.freeze([
    'Cadangan otomatis di HP ini: pilih jadwal 1, 7, 14, atau 30 hari. AccuPro menyimpan 5 cadangan terbaru.',
    'Google Drive (opsional): cadangan terenkripsi bisa disimpan ke folder tersembunyi AccuPro, hanya jika Anda menghubungkannya.',
    'Bug layar Cadangkan & Pulihkan diperbaiki: bagian "Cadangan otomatis" tidak lagi berstatus Belum tersedia.',
  ]),
  '1.16.0': Object.freeze([
    'Statistik: bagian baru untuk kasir, stok dan aset, gaji dan pajak, piutang, utang, bank, anggaran, riwayat, dan sistem.',
    'Statistik: grafik, garis waktu aktivitas, dan daftar perhatian yang langsung mengarah ke halaman terkait.',
    'Android: izin notifikasi dan alarm diminta sekali di awal, sehingga pengingat langsung bisa dipakai.',
  ]),
  '1.15.0': Object.freeze([
    'Isi setiap halaman sekarang naik dan memudar berurutan, tidak muncul sekaligus.',
    'Perpindahan antarhalaman lebih halus. Jawaban di Bantuan memudar saat dibuka.',
    'Gerak dimatikan otomatis jika sistem meminta pengurangan animasi.',
  ]),
  '1.14.0': Object.freeze([
    'Kasir: keranjang tetap di samping katalog pada layar lebar.',
    'Pindai struk, unduh data, dan lapor bug: formulir utama dan panduan di samping.',
    'Bantuan: cari dan panduan form di utama, status dan lapor bug di samping.',
  ]),
  '1.13.0': Object.freeze([
    'Beranda: transaksi terbaru di samping ringkasan pada layar lebar.',
    'Statistik: administrasi dan menu lanjutan di samping pada layar lebar.',
    'Anggaran dan perubahan modal: form periode di samping, hasil di utama.',
  ]),
  '1.12.0': Object.freeze([
    'Jurnal baru dan penyesuaian: pratinjau di samping form pada layar lebar.',
    'Pajak, gaji, pembagian keuntungan, kurs, dan konversi satuan: form utama dan ringkasan di samping.',
    'Kalkulator PPN dan diskon: input di kiri, hasil di kanan pada layar lebar.',
  ]),
  '1.11.0': Object.freeze([
    'Buku besar, neraca saldo, dan piutang atau utang: ringkasan di samping, daftar di utama.',
    'Pelanggan, produk, persediaan, aset, bank, dan notifikasi: form di samping pada layar lebar.',
    'Layout menyesuaikan lebar layar, tanpa perubahan data.',
  ]),
  '1.10.0': Object.freeze([
    'Kalender: ringkasan di atas, jurnal hari terpilih di samping.',
    'Kategori akun: ringkasan dan komposisi di samping daftar.',
    'Tampilan kalender dan kategori lebih rapi di layar lebar.',
  ]),
  '1.9.0': Object.freeze([
    'Daftar jurnal: ringkasan di samping, pencarian di atas daftar.',
    'Transfer: ringkasan Dari dan Ke di atas form.',
    'Bagan akun: form tambah akun di samping daftar.',
    'Arsip catatan lama: angka dan progres di samping.',
  ]),
  '1.8.0': Object.freeze([
    'Daftar menu lebih mudah dibaca: garis tipis, bukan kartu seragam.',
    'Ringkasan Laporan ditampilkan sebagai satu panel angka.',
    'Tampilan Setelan dan Laporan lebih rapi di layar kecil.',
  ]),
  '1.7.0': Object.freeze([
    'Menu Setelan tampil di samping pada layar lebar.',
    'Halaman Laporan: tren dan daftar laporan dibagi dua kolom.',
    'Ringkasan Neraca, Laba Rugi, dan Arus Kas ada di samping tabel.',
  ]),
  '1.6.0': Object.freeze([
    'Cadangan otomatis dibuat sebelum pembaruan dipasang.',
    'Cek pembaruan manual, dengan pilihan saluran stabil atau beta.',
    'File pembaruan diperiksa sidiknya sebelum dipasang.',
    'Kunci otomatis setelah beberapa menit tidak dipakai.',
    'Pengingat cadangan setiap minggu (bisa diubah).',
    'Pengingat stok menipis saat toko diaktifkan.',
    'Jam 24 jam di sebelah ikon notifikasi.',
    'Ringkasan Beranda lebih lengkap.',
  ]),
})

export function whatsNewFor(version) {
  return WHATS_NEW[version] ?? []
}
