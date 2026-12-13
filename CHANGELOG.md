# Changelog

All notable changes to AccuPro are documented here.

## [1.18.4] - 2026-12-12

Perubahan dokumentasi. Aplikasi tidak berubah.

- **README**: ditulis ulang untuk halaman utama GitHub. Isinya mencakup cara unduh, fitur, privasi, cadangan, keamanan, status pengujian, dan cara membangun dari source.
- **Batasan**: bagian status menyebut hal yang belum diuji di HP fisik dan di Windows serta Linux.

## [1.18.3] - 2026-12-12

Perubahan teks situs publik. Aplikasi tidak berubah.

- **Bahasa**: kalimat di beranda dibuat lebih sederhana dan langsung. Istilah teknis seperti lint, sidik SHA-256, dan biometrik diganti kata yang lebih umum.
- **Isi**: semua klaim tetap sama. Halaman Kebijakan Privasi dan Ketentuan Layanan tidak diubah.

## [1.18.2] - 2026-12-12

Perbaikan tampilan situs publik. Aplikasi tidak berubah.

- **Tipografi**: skala judul, paragraf, dan jarak dibuat konsisten di seluruh halaman. Teks isi minimal 16 px, dan judul memakai penyeimbang baris.
- **Bagian Tampilan**: latar gelap dengan cahaya lembut, judul dua kolom, dan nomor urut pada setiap layar.
- **Beranda**: tag "Tetap jalan tanpa internet" di bagian atas dihapus.

## [1.18.1] - 2026-12-12

Perbaikan tampilan situs publik. Aplikasi tidak berubah.

- **Galeri layar**: di HP tetap geser samping dalam satu baris. Di desktop tampil dalam grid tiga kolom (empat kolom di layar lebar) yang turun ke bawah.
- **Foto utama**: tiga layar dari screenshot baru, tanpa latar hitam, dengan sudut yang sedikit membulat.
- **Bingkai ponsel**: sudut di galeri dibuat lebih kecil, tetap tidak kotak.
- **Bagian ajakan**: gambar latar tidak lagi tampak seperti kotak.

## [1.18.0] - 2026-12-12

Situs publik AccuPro diperbarui. Aplikasi tidak berubah.

- **Gratis 100%, tanpa iklan**: beranda, kelebihan, dan halaman unduh sekarang menyebut AccuPro gratis 100% dan tidak menampilkan iklan.
- **Tampilan utama**: tiga layar aplikasi ditampilkan dalam satu foto yang sudah dipotong, dengan efek miring dan melayang.
- **Galeri layar**: jarak dari tepi layar di HP diperbesar, dan bingkai ponsel dibuat lebih tipis.

## [1.17.14] - 2026-12-12

Situs publik (beranda, Kebijakan Privasi, Ketentuan Layanan) dirombak. Aplikasi tidak berubah.

- **Beranda**: fitur lengkap per area, kelebihan, perangkat yang didukung, dan galeri layar dari aplikasi. Tombol unduh mengarah ke rilis terbaru di GitHub.
- **Tampilan**: foto layar dipotong dan dibingkai ponsel. Animasi halus saat digulir dan efek 3D pada tampilan utama. Animasi berhenti jika pengurangan gerak diaktifkan.
- **Pratinjau**: `npm run dev:web` menjalankan situs di port 8000.
- **Pencarian dan berbagi**: metadata Open Graph dan Twitter, plus gambar pratinjau 1200×630.
- **Koreksi**: teks "Toko/Kasir masih dalam pengembangan" dihapus karena menu Toko sudah ada di aplikasi.

## [1.17.13] - 2026-12-12

Perbaikan unduhan pembaruan di Android.

### Perbaikan bug
- **"Failed to fetch" saat unduh pembaruan**: WebView memblokir unduhan dari CDN GitHub (CORS), jadi tombol "Cadangkan data lalu unduh" gagal setelah cadangan dibuat. Unduhan sekarang dilakukan di sisi native.

### Perubahan
- **Android**: APK diunduh ke cache aplikasi, sidik SHA-256 diverifikasi, lalu pemasang dibuka. Izin "Pasang aplikasi tidak dikenal" diminta bila belum aktif.
- **Keamanan**: sumber unduhan hanya GitHub (`github.com`, `release-assets.githubusercontent.com`, `objects.githubusercontent.com`).
- **Desktop dan browser**: alur tidak berubah.

### Belum diverifikasi
- Build APK dan pemasangan di perangkat Android belum diuji.

## [1.17.12] - 2026-12-12

Pembersihan setelah 1.17.11. Varian debug-log dihapus.

- **Dihapus**: varian `debugLog` di Gradle, `DebugLogServer.kt`, `src/services/debugLog.js`, pemanggilan di `main.jsx` dan `AccuProPlugin.kt`, serta opsi `android_debug_log` dan langkah `assembleDebugLog` di CI.
- **CI**: langkah penandatanganan dan upload kembali ke nama APK rilis. Draft release kembali dibuat seperti biasa.
- **Repo**: file Google Drive yang tertinggal di repo (`googleDrive.js`, `googleDriveWeb.js`, tes `google-drive-*`) harus dihapus lewat git. Tes lama `google-drive-web.test.mjs` membuat CI run #22 gagal.
- **Belum diverifikasi**: build APK di CI setelah pembersihan ini.

## [1.17.11] - 2026-12-12

Fitur cadangan ke Google Drive dihapus.

- **Dihapus**: bagian "Cadangan ke Google Drive" di Cadangkan & Pulihkan, layanan Drive di aplikasi, login Google, dan dependensi `@southdevs/capacitor-google-auth` beserta patch-package.
- **Dihapus dari build**: secret `VITE_GOOGLE_WEB_CLIENT_ID` tidak lagi dibaca CI, dan entri di `.env.example` ikut dihapus.
- **Halaman privasi**: bagian Google Drive dihapus. Halaman sekarang menyatakan bahwa aplikasi tidak meminta akses ke akun Google.
- **Tetap ada**: cadangan lokal otomatis, file `.apbak` terenkripsi untuk pindah HP, dan cadangan sebelum pembaruan.
- **Yang perlu dilakukan manual**: client OAuth dan branding di Google Cloud tidak lagi dipakai. Bisa dihapus dari Google Cloud Console bila tidak diperlukan.
- **Belum diverifikasi**: `npm ci` dengan lock baru dan build APK di CI setelah penghapusan.

## [1.17.10] - 2026-12-12

Perbaikan CI untuk build debug-log.

- **Upload artifact**: build debug-log sebelumnya selesai dibangun dan ditandatangani, tetapi langkah upload gagal karena mencari APK dengan nama rilis. Sekarang nama file diambil dari langkah penandatanganan, jadi mengikuti varian (`-debug-log.apk` atau `-go-capacitor.apk`).
- **Build rilis tidak berubah.**
- **Belum diverifikasi**: build debug-log belum dijalankan ulang di CI setelah perbaikan ini.

## [1.17.9] - 2026-12-12

Log debug dengan kode akses, dan varian debug-log yang bisa menimpa APK rilis.

- **Koreksi keamanan 1.17.8**: sebelumnya tertulis bahwa aplikasi lain tidak bisa membaca log. Itu tidak benar. Loopback bisa dihubungi aplikasi lain di HP yang sama. Sekarang setiap sesi memakai kode acak yang hanya tampil di notifikasi AccuPro. Tanpa kode, koneksi ditolak.
- **Kode berubah** setiap aplikasi dibuka. Kode juga dicatat di logcat (`adb logcat -s AccuPro`) bila notifikasi tidak bisa tampil.
- **Varian `debugLog`** di Gradle: package, versi, dan kunci sama dengan rilis, tetapi `debuggable`. Bisa menimpa APK rilis tanpa uninstall, jadi data tetap ada.
- **CI**: workflow manual dengan opsi `android_debug_log`. Menghasilkan `AccuPro-<versi>-debug-log.apk` sebagai artifact, ditandatangani kunci rilis. Tidak membuat draft release. Build rilis tidak berubah.
- **Belum diverifikasi**: kode Kotlin belum dikompilasi di sandbox (tidak ada Android SDK). Varian debug-log belum dibuild CI dan belum diuji di perangkat.

## [1.17.8] - 2026-12-12

Log debug untuk Termux, hanya di APK debug.

- **Port log lokal**: APK yang debuggable membuka `127.0.0.1:8765`. Dari Termux di HP yang sama: `nc 127.0.0.1 8765`. Riwayat 300 baris terakhir dikirim saat sambungan dibuka.
- **Isi log**: console (log, info, warn, error), error JavaScript yang tidak tertangkap, dan promise yang gagal, dengan stack. Log native juga masuk ke logcat.
- **Sensor**: `Bearer` token, access/refresh/id token, password, PIN, dan kode pemulihan diganti `***` sebelum dikirim. Baris dibatasi 2000 karakter.
- **Keamanan**: hanya loopback, tidak bisa dibaca dari Wi-Fi atau aplikasi lain. Build release tidak membuka port dan `debuggable` tidak diubah.
- **Belum diverifikasi**: kode Kotlin belum dikompilasi di sandbox (tidak ada Android SDK). APK debug belum dibuild dan diuji di perangkat.

## [1.17.7] - 2026-12-12

Perbaikan tombol Google Drive yang macet di "Memproses…".

- **Tidak lagi macet**: tahap memuat plugin dan `initialize` sekarang punya batas waktu 20 detik. Jika tidak merespons, tombol kembali aktif dan muncul pesan "Layanan Google tidak merespons. Tutup aplikasi, buka lagi, lalu coba lagi."
- **Status lebih awal**: "Menyiapkan login Google…" tampil sebelum pekerjaan apa pun dimulai, sehingga macet di tahap awal tetap terlihat.
- **Belum diverifikasi**: penyebab macet di perangkat yang dilaporkan belum dipastikan. Uji login di HP setelah build CI.

## [1.17.6] - 2026-12-12

Pengaturan screenshot untuk laporan.

- **Blokir screenshot**: Keamanan punya pengaturan baru di Android. Aktif secara default, seperti sebelumnya: screenshot, rekaman layar, dan pratinjau aplikasi terbaru diblokir.
- **Matikan untuk laporan**: saat dimatikan, screenshot dan rekaman layar diizinkan. Layar menampilkan peringatan bahwa data bisa terlihat orang lain.
- **Tersimpan**: pilihan disimpan di perangkat dan dipakai lagi saat aplikasi dibuka.
- **Belum tersedia**: di browser dan desktop bagian ini tidak ditampilkan.
- **Belum diverifikasi**: APK belum dibuild dan diuji di perangkat. Cek di HP: matikan pengaturan, ambil screenshot, lalu nyalakan lagi dan pastikan screenshot diblokir.

## [1.17.5] - 2026-12-12

Perbaikan navigasi dan tata letak di seluruh aplikasi.

- **Mulai dari atas**: setiap pindah halaman langsung ke bagian atas layar, termasuk saat kembali ke halaman yang sebelumnya digulir ke bawah. Link dengan `#bagian` (mis. dari Pusat Bantuan) tetap langsung ke bagian itu.
- **Edit dan Ubah menggulir ke form**: di Bagan akun, Produk, dan Pelanggan, tombol Edit atau Ubah menggulir ke form jika form itu belum terlihat (misalnya di bawah daftar). Form yang sudah terlihat tidak digulir. Reduced motion dihormati.
- **Panel bantuan form**: "Apa isi dan cara mengisi form ini?" tampil penuh di bawah judul. Sebelumnya bisa muncul di samping judul, misalnya di Cadangkan & Pulihkan dan Keamanan.
- **Belum diverifikasi**: perilaku scroll belum dites di perangkat Android. Cek juga di browser dengan `npm run dev`.

## [1.17.4] - 2026-12-12

Situs publik untuk Vercel dalam satu repositori. Aplikasi tidak berubah.

- **Mode build landing**: `npm run build:landing` (`vite build --mode landing`) hanya memuat beranda, Kebijakan Privasi (`/privacy`), dan Ketentuan Layanan (`/terms`). Rute aplikasi dialihkan ke beranda, dan kode aplikasi tidak ikut dibundel.
- **Vercel**: `vercel.json` memakai `npm run build:landing`, output `dist`, dan rewrite semua rute ke `index.html`.
- **Tidak berubah**: `npm run dev`, build APK, dan build desktop tetap menampilkan aplikasi di `/`.
- **Belum diverifikasi**: deployment Vercel dan domain `accupro.prixmastudio.web.id` belum diuji. Isi kebijakan privasi perlu ditinjau sebelum dipublikasikan.

## [1.17.3] - 2026-12-12

Google Drive bisa dicoba di browser saat pengembangan, sebelum build APK.

- **Login Google di browser**: dengan `npm run dev`, tombol "Hubungkan Google Drive" membuka jendela login Google lewat Google Identity Services. Scope yang diminta sama dengan Android: `drive.appdata`.
- **Setup untuk browser**: tambahkan origin halaman (misalnya `http://127.0.0.1:5173`) ke "Asal JavaScript yang diotorisasi" pada client Web di Google Cloud. Isi `VITE_GOOGLE_WEB_CLIENT_ID` di `.env.local`. Akun Google yang dipakai harus terdaftar sebagai test user selama consent screen masih mode Testing.
- **Batas**: jalur browser hanya aktif saat mode pengembangan. Build produksi dan Electron tetap menampilkan pesan "tersedia di aplikasi Android".
- **Belum diverifikasi**: login Google yang sebenarnya belum dijalankan di sandbox (tidak ada akun dan jaringan ke Google). Uji langsung di browser dan di perangkat Android.

## [1.17.2] - 2026-12-12

Perbaikan login Google Drive di Android: tombol sekarang memberi respons, dan token mendapat izin Drive.

- **Respons tombol**: saat "Hubungkan Google Drive" ditekan, status ditampilkan di dekat tombol. Pesan error juga muncul di sana, tidak lagi di bagian atas halaman.
- **Login tidak menggantung**: proses dibatasi 2 menit. Jika dibatalkan atau gagal, pesannya dibuat lebih jelas.
- **Urutan login**: aplikasi memanggil `initialize` dengan ID klien Web dan scope Drive sebelum `signIn`. Sebelumnya `signIn` ditolak plugin karena `initialize` belum dipanggil.
- **Izin Drive pada token**: patch plugin Android sekarang meminta scope Drive untuk token akses, bukan hanya profil dan email. Tanpa ini, unggah ke Drive ditolak dengan 403.
- **Belum diverifikasi**: patch Java plugin belum dibuild di sandbox (tidak ada Android SDK). Pastikan dengan build CI dan uji login di perangkat.

## [1.17.1] - 2026-12-12

Perbaikan build CI agar Google Drive dan admin WhatsApp ikut masuk ke APK rilis.

- **Google Drive di APK rilis**: langkah build di CI sekarang meneruskan `VITE_GOOGLE_WEB_CLIENT_ID` dari secret repositori. Sebelumnya nilai itu tidak pernah sampai ke `npm run build`, sehingga bagian Drive selalu menampilkan "belum dikonfigurasi".
- **Admin WhatsApp**: `VITE_ADMIN_WHATSAPP` juga diteruskan ke build yang sama. Nama secret harus sama dengan di `.env.example`.
- **Plugin Google Auth**: patch lokal di `patches/` menghapus repositori jcenter dan classpath AGP lama dari `build.gradle` plugin, karena plugin tidak memakainya. Ini mengurangi unduhan Gradle dan kegagalan 429 dari Maven. Patch dipasang otomatis lewat `postinstall`.
- **Belum diverifikasi**: build Gradle dan APK rilis di CI setelah perubahan ini, serta alur Drive di perangkat Android.

## [1.17.0] - 2026-12-12

Cadangan jadi lebih mudah: cadangan otomatis di HP, dan Google Drive sebagai pilihan tambahan.

- **Cadangan otomatis (Android)**: aktifkan di Penyimpanan, pilih jadwal 1, 7, 14, atau 30 hari. AccuPro membuat cadangan saat aplikasi dibuka bila jadwal sudah lewat. Lima cadangan terbaru disimpan; cadangan manual tidak pernah dihapus otomatis. Kegagalan ditampilkan di halaman dan dicoba lagi saat aplikasi dibuka berikutnya.
- **Google Drive (opsional, Android)**: hanya aktif bila Anda menekan "Hubungkan Google Drive". Cadangan disimpan terenkripsi di folder tersembunyi AccuPro (izin `drive.appdata`, aplikasi tidak bisa membaca berkas Drive lain). Kode pemulihan ditampilkan sekali saat cadangan dibuat. Fitur ini butuh `VITE_GOOGLE_WEB_CLIENT_ID` saat build; tanpa itu bagian Drive hanya menampilkan keterangan belum dikonfigurasi.
- **Bug Cadangkan & Pulihkan**: bagian "Cadangan otomatis" yang sebelumnya berstatus "Belum tersedia" dan tombol lokasi yang nonaktif sudah diganti dengan kontrol cadangan otomatis dan Google Drive. Perbaikan ini belum diuji di browser atau perangkat.
- **APK universal**: satu file APK untuk perangkat 32-bit dan 64-bit (arm, arm64, x86, x86_64). Tidak ada APK terpisah per ABI.
- **Belum diverifikasi**: alur Google Drive dan cadangan otomatis di perangkat Android nyata, serta ukuran APK universal di CI. Tangkapan layar 1280 dan 390 px masih tertunda karena backend tidak berjalan di sandbox.

## [1.16.0] - 2026-12-12

Statistik menjadi pusat semua data aplikasi, dan izin Android diminta sejak awal.

- **Statistik, bagian baru**: Kasir & Toko, Stok & Aset, SDM & Pajak, Piutang/Utang/Bank, Anggaran & Rasio, Aktivitas & Riwayat, Kategori & Biaya Produksi, dan Sistem & Data. Setiap bagian punya state memuat, kosong, error, dan tombol coba lagi.
- **Statistik, sumber per bagian**: satu sumber yang gagal hanya memengaruhi bagiannya sendiri. Bagian yang butuh aplikasi yang berjalan ditandai tidak tersedia di mode uji.
- **Statistik, visual**: grafik batang, area, dan donut; peta aktivitas jurnal 12 minggu; garis waktu kejadian terbaru; daftar perhatian (piutang lewat tempo, stok habis, anggaran terlampaui, batas omzet UMKM, dan lainnya) yang mengarah ke halaman terkait.
- **Statistik, navigasi**: filter periode dan tautan cepat ke setiap bagian. Keuangan (neraca, arus kas, komposisi beban) tetap di atas.
- **Izin awal (Android)**: setelah gerbang keamanan, aplikasi menampilkan satu layar izin: notifikasi, alarm tepat waktu, dan penyimpanan untuk Android 12 ke bawah. Layar hanya muncul sekali. Pengguna bisa memilih "Nanti saja". Izin alarm hanya diminta bila belum diizinkan.
- **Kamera**: tidak diminta di awal. Scan Struk membuka kamera lewat aplikasi kamera sistem.
- Tes `integration-contract` menunjuk ke `statisticsHub.js` karena pemanggilan AR/AP pindah ke sana.
- Screenshot 1280 dan 390 px belum bisa diambil di sandbox karena backend tidak berjalan. Verifikasi visual masih tertunda.

## [1.15.0] - 2026-11-30

Micro-animasi di semua halaman, supaya tidak terasa kaku. Tidak ada library baru: memakai `motion` yang sudah ada dan CSS.

- **Isi halaman**: blok utama naik dan memudar berurutan (jeda 50 ms per blok, maksimal 250 ms). Daftar panjang tidak diperlambat karena jeda berhenti di item keenam.
- **Workspace**: kolom utama lalu samping muncul berurutan di layar lebar.
- **Perpindahan halaman**: halaman lama memudar keluar lebih jelas, lalu halaman baru tampil dengan urutan di atas.
- **Gerbang**: 404, kunci, dan layar migrasi data ikut naik.
- **Bantuan**: jawaban dan penjelasan form memudar saat dibuka.
- **Reduced motion**: `MotionConfig reducedMotion="user"` dipasang di AppShell. Jeda dan durasi animasi juga dinolkan saat sistem meminta pengurangan animasi.
- Sidebar tidak diberi stagger, sesuai tes `ui-polish`.

## [1.14.0] - 2026-11-30

Perombakan layout, batch 5 (sisa halaman). Dengan rilis ini, seluruh rencana perombakan layout dari batch 1 sampai 5 selesai di kode.

- **Kasir**: katalog dan keranjang tetap dua kolom mulai dari xl. Keranjang sekarang lengket hanya di xl. Di lebar 1024 sampai 1279 px keranjang turun di bawah katalog, bukan lengket di atasnya.
- **Pindai Struk**: foto dan pratinjau di utama, catatan dan tombol catat jurnal di samping.
- **Unduh Data**: jurnal di utama, daftar akun di samping.
- **Bantuan**: pencarian, pertanyaan umum, dan panduan per form di utama. Ringkasan status dan tautan lapor bug di samping.
- **Lapor Bug**: formulir di utama, tautan kirim sendiri lewat GitHub di samping.
- Tidak diubah: Toko (bagian isinya sudah dikerjakan di batch sebelumnya), Kunci (layar kunci satu kolom di tengah), dan halaman 404 (sudah satu fokus di tengah).
- Tidak ada perubahan pada data, perhitungan, atau cara menyimpan.
- Screenshot 1280 dan 390 px belum bisa diambil di sandbox karena backend tidak berjalan.

## [1.13.0] - 2026-11-30

Perombakan layout, batch 4 (laporan dan beranda). Indeks Laporan dan Detail Laporan sudah berbentuk dua kolom sejak sebelumnya, sehingga tidak diubah.

- **Beranda**: ringkasan dan grafik di utama, transaksi terbaru di samping pada layar lebar. Hero dan kartu saldo tidak berubah.
- **Statistik**: kartu, grafik, dan posisi neraca di utama, administrasi dan menu lanjutan di samping.
- **Anggaran dan Rasio**: form bulan dan form target di samping, anggaran vs realisasi dan rasio di utama. Di layar kecil, form tetap di atas hasil.
- **Perubahan Modal**: pilihan periode di samping, laporan di utama.
- **Komponen `Workspace`**: tidak ada perubahan selain yang dicatat di 1.12.0.
- Tidak ada perubahan pada data, perhitungan, atau cara menyimpan.
- Screenshot 1280 dan 390 px belum bisa diambil di sandbox karena backend tidak berjalan.

## [1.12.0] - 2026-11-30

Perombakan layout, batch 3 (form). Hampir semua form sekarang punya isian utama di kiri dan ringkasan atau hasil di samping pada layar lebar.

- **Jurnal Baru**: ringkasan keseimbangan debit dan kredit, pesan periksa, dan tombol simpan di samping.
- **Jurnal Penyesuaian**: pratinjau di samping form. Sebelum pratinjau dibuat, samping menampilkan keterangan singkat.
- **Pajak PPh Final UMKM**: form omzet bulanan dan riwayat di utama, pengaturan wajib pajak dan panduan di samping.
- **Gaji Karyawan**: form catat gaji dan riwayat di utama, karyawan baru, daftar karyawan, dan panduan di samping.
- **Pembagian Keuntungan**: produk dan editor produk di utama, bahan di samping.
- **Konversi Satuan**: isian di utama, hasil di samping.
- **Kurs USD dan IDR**: konversi di utama, sumber kurs di samping.
- **Kalkulator PPN dan Diskon**: isian di kiri, hasil di kanan pada layar lebar.
- **Komponen `Workspace`**: ringkasan di samping sekarang bisa digulir sendiri jika lebih tinggi dari layar, sehingga bagian bawahnya tetap bisa dibaca.
- Sudah dikerjakan sebelumnya: Akun dan Transfer (1.9.0), Bank (1.11.0). Kalkulator biasa tidak diubah karena sudah satu fokus di tengah.
- Tidak ada perubahan pada data, perhitungan, atau cara menyimpan.
- Screenshot 1280 dan 390 px belum bisa diambil di sandbox karena backend tidak berjalan.

## [1.11.0] - 2026-11-30

Perombakan layout, batch 2 (sisa) dan satu halaman batch 3 (Bank). Halaman batch 2 sudah seluruhnya berubah.

- **Buku Besar**: pilihan akun dan saldo akhir di samping, mutasi di utama.
- **Neraca Saldo**: filter di samping tabel.
- **Piutang dan Utang terbuka**: hitung ulang umur dan form tagihan baru di samping, daftar di utama.
- **Pelanggan**: form di samping daftar pelanggan.
- **Produk**: form produk dan stok masuk di samping, daftar dan kategori di utama.
- **Persediaan** dan **Aset Tetap**: form di samping, daftar di utama.
- **Bank**: form di samping daftar mutasi.
- **Notifikasi**: daftar jatuh tempo di utama, pengaturan pengingat di samping pada layar lebar.
- Tidak ada perubahan pada data, perhitungan, atau cara menyimpan.
- Screenshot 1280 dan 390 px belum bisa diambil di sandbox karena backend tidak berjalan, jadi tampilan belum diverifikasi visual.

## [1.10.0] - 2026-11-30

Perombakan layout, batch 4 dan 5 (sebagian kecil). Sebagian besar halaman belum diubah.

- **Kalender**: jurnal pada hari terpilih ada di samping kalender pada layar lebar.
- **Kategori Akun**: ringkasan dan komposisi akun ada di samping daftar.
- Tidak ada perubahan pada data, perhitungan, atau cara menyimpan.

## [1.9.0] - 2026-11-30

Perombakan layout, batch 2 dan 3 (sebagian). Sebagian besar halaman daftar dan form belum diubah dan menyusul.

- **Komponen baru `Workspace`**: isi utama di kiri dan ringkasan atau form di kanan pada layar lebar (xl ke atas). Di layar kecil keduanya menumpuk, dan ringkasan bisa dipindah ke atas.
- **Daftar Jurnal**: ringkasan angka di samping, pencarian dan daftar di utama.
- **Transfer**: kartu Dari dan Ke di samping form.
- **Bagan Akun**: form tambah akun di samping daftar akun.
- **Arsip catatan lama** (Invoice, Tagihan, Piutang, Utang): angka dan progres di samping daftar.
- Tidak ada perubahan pada data, perhitungan, atau cara menyimpan.

## [1.8.0] - 2026-11-30

Perombakan layout, batch 1: komponen bersama dan dua halaman indeks.

- **Daftar tautan**: menu Setelan dan daftar Laporan memakai satu permukaan per kelompok dengan garis pemisah tipis, bukan grid kartu dengan ikon di atas judul.
- **Ringkasan angka Laporan**: empat angka ditampilkan sebagai satu panel. Angka pertama (Neraca) lebih besar.
- Komponen baru: `LinkList` dan `StatStrip` (dipakai ulang di batch berikutnya).
- Warna, judul, dan isi halaman tidak berubah.

## [1.7.0] - 2026-11-30

Perombakan layout: tiap halaman disusun ulang sesuai fungsinya. Warna dan judul belum berubah.

- **Setelan**: menu di sisi kiri pada layar lebar (xl ke atas) sehingga bisa pindah antarbagian tanpa kembali ke daftar. Di layar sedang, kartu menu tampil dua kolom.
- **Laporan**: halaman indeks dibagi dua kolom (tren di kiri, daftar laporan di kanan). Halaman Neraca, Laba Rugi, dan Arus Kas menaruh ringkasan angka di samping tabel pada layar lebar.
- Menu Setelan dipusatkan di satu berkas agar halaman indeks dan navigasi samping selalu sama.

## [1.6.0] - 2026-12-11

Fitur baru: pembaruan, keamanan, pengingat, dan Beranda.

- **Pembaruan aplikasi**: cek versi baru secara manual (Pengaturan > Pembaruan aplikasi) dan otomatis sekali sehari saat aplikasi dibuka. Pilihan saluran Stabil atau Beta.
- **Cadangan sebelum pembaruan**: aplikasi membuat cadangan data dulu sebelum file pembaruan diunduh dan dipasang. Cadangan otomatis hanya tersedia di aplikasi desktop dan Android.
- **Verifikasi file**: file pembaruan dicocokkan dengan sidik SHA-256 dari GitHub sebelum disimpan. Jika tidak cocok, file tidak dipasang.
- **Tingkat pembaruan**: patch tanpa notifikasi; minor muncul sebagai notifikasi; major muncul sebagai popup yang tidak bisa ditutup (hanya di desktop dan Android).
- **Apa yang baru**: ringkasan perubahan muncul sekali setelah versi berganti.
- **Peringatan versi lama**: jika aplikasi dibuka dengan versi yang lebih lama dari yang pernah dipakai di perangkat itu, peringatan ditampilkan. Perlindungan data di sisi backend belum ada pada versi ini.
- **Kunci otomatis**: aplikasi terkunci setelah 1, 5, 15, atau 30 menit tidak dipakai (default 5). Berlaku jika PIN aktif. Biometrik tetap dicoba lebih dulu, dan PIN dipakai jika biometrik dibatalkan.
- **Pengingat cadangan mingguan**: default pengingat cadangan sekarang setiap 7 hari.
- **Pengingat stok menipis**: aktif saat toko (mode kasir) dipakai. Batas stok bisa dipilih 3, 5, 10, atau 20.
- **Beranda**: kartu kas masuk, kas keluar, jumlah jurnal bulan ini, cadangan terakhir, dan stok menipis (jika toko aktif).
- **Jam**: jam 24 jam di sebelah ikon notifikasi.

Lihat `docs/RELEASE_STATUS_KASIR.md` (keputusan 53).

## [1.5.2] - 2026-12-11

Perbaikan alur rilis. Tidak ada perubahan aplikasi dibanding 1.5.1.

- Draft release sekarang bisa dibuat dari tab Actions dengan tombol **Run workflow** pada branch `main`. Tag `v<versi>` dibuat otomatis dari `package.json`, jadi tidak perlu lagi membuat tag manual.
- Kalau release dengan tag itu sudah dipublish, workflow berhenti dan tidak menimpa apa pun. Naikkan versi dulu.

Lihat `docs/RELEASE_STATUS_KASIR.md` (keputusan 52).

## [1.5.1] - 2026-12-11

Perbaikan build rilis. Tidak ada perubahan fitur dibanding 1.5.0.

- Installer Linux `.deb` sekarang bisa dibuat. Sebelumnya gagal karena `package.json` belum punya author dengan email dan homepage.
- Satu workflow `build.yml` membuat 6 file dalam satu draft release: APK Android, `.exe` Windows, `.AppImage` dan `.deb` Linux, serta zip dan 7z kode sumber.
- Pembuatan zip dan 7z sekarang memastikan `gradlew` tetap bisa dijalankan (izin 755), dan pesan kegagalannya jelas.
- `build-apk.yml` yang lama dihapus. Di repo, file itu harus dihapus juga (lihat catatan rilis).

Lihat `docs/RELEASE_STATUS_KASIR.md` (keputusan 51).

## [1.5.0] - 2026-12-11

Fitur baru: **AccuPro di Windows dan Linux** (Electron), dan satu draft release untuk semua platform.

- Installer **Windows** (`.exe`) dan paket **Linux** (`.AppImage` dan `.deb`) untuk x64. Aplikasi desktop memakai data dan backend yang sama dengan versi Android. Data disimpan terenkripsi dengan kunci dari penyimpanan kunci sistem (GNOME Keyring atau KWallet di Linux).
- Tampilan menyesuaikan orientasi dan lebar layar: layar sempit, tablet, landscape, dan jendela desktop yang diperkecil.
- Satu workflow `build.yml` membuat 6 file dalam satu draft release: APK Android, `.exe` Windows, `.AppImage` Linux, `.deb` Linux, serta `accupro-v1.5.0.zip` dan `accupro-v1.5.0.7z` (isi sama).
- iOS dan macOS **tidak didukung**. Dinyatakan di dokumentasi dan halaman unduhan.

Belum diuji di perangkat Windows dan Linux. Lihat `docs/RELEASE_STATUS_KASIR.md` (keputusan 50).

## [1.4.0] - 2026-12-11

Fitur baru: **Pusat Bantuan** dengan penjelasan untuk setiap form, ditulis dengan bahasa sehari-hari.

- Setiap form yang kurang jelas punya ikon (?) kecil di bawah judulnya. Ikon itu membuka tiga bagian: isi form, cara mengisi, dan fungsinya. Ada 38 form yang sudah dijelaskan, mulai dari Jurnal Baru, Penyesuaian, Penutupan buku, Gaji, Pajak, Stok, Aset, Kas dan bank, Kasir, Shift, Pelanggan, Pengaturan kasir, Kalkulator, Pembagian Keuntungan, dan Konversi Satuan.
- Halaman **Pusat Bantuan** (`/help`) memuat bagian baru **Panduan per form** yang bisa dibuka dan dicari. Tautan di setiap ikon mengarah langsung ke penjelasan form tersebut.
- Pertanyaan umum ditulis ulang tanpa istilah pajak dan nomor peraturan. Isinya tetap sama: saldo awal, cadangan, PIN, dan Scan Struk.

Tidak ada perubahan data, skema, atau kode Go. Penjelasan form tidak butuh internet. Lihat `docs/RELEASE_STATUS_KASIR.md` (keputusan 49).

## [1.3.0] - 2026-12-11

Fitur baru: **satuan dan konversi** di Pembagian Keuntungan, plus halaman **Konversi Satuan** baru.

- Bahan punya satuan beli: berat (mg, g, ons, pon, kg, kuintal, ton, lb, oz), volume (ml, cl, dl, l, sdt, sdm, fl oz, galon), atau hitungan (butir, buah, biji, lembar, batang, siung, sachet, bungkus, pak, pcs). Harga dimasukkan per satuan itu, misal per kg atau per liter.
- Setiap baris resep boleh memakai satuan lain yang sejenis, misal bahan dibeli per kg tapi resep memakai gram. Setiap baris menampilkan perhitungannya, misal `250 g = 0,25 kg` lalu `Hitung: 0,25 kg × Rp 120 = Rp 30`.
- Harga per satuan lain ditampilkan di bawah setiap bahan dengan rumusnya, misal `Rp 120.000 ÷ 1.000 g = Rp 120 per g`.
- Berat ke volume (misal susu: gram di resep, harga per liter) memakai berat jenis bahan (gram per ml), opsional. Tanpa berat jenis, satuan berat dan volume tidak dicampur dan resepnya diberi peringatan.
- Data lama tetap terbaca. Satuan teks lama seperti "gram" atau "liter" dikenali otomatis. Satuan lain yang diketik bebas tetap bisa dipakai, tetapi hanya cocok dengan dirinya sendiri.
- Halaman baru **Konversi Satuan** di menu Kalkulator (`/tools/konversi-satuan`). Mode pertama mengubah jumlah ke satuan lain dan menampilkan semua setaranya. Mode kedua menghitung harga per satuan dari total harga dan jumlahnya. Halaman ini hanya menghitung di perangkat dan tidak menyimpan apa pun.

Tidak ada perubahan skema atau kode Go. Data bahan disimpan di `app_settings` seperti sebelumnya. Lihat `docs/RELEASE_STATUS_KASIR.md` (keputusan 48).

## [1.2.1] - 2026-12-11

Perbaikan tooling lokal: skrip `dev.sh` di root menjalankan backend Go dev dan UI Vite dalam satu terminal. Backend di `127.0.0.1:8080`, UI di `http://127.0.0.1:5173`. Ctrl+C menghentikan keduanya. Skrip ini di-ignore lewat `.gitignore`, jadi tidak ikut commit dan tidak masuk ZIP.

Tidak ada perubahan perilaku aplikasi. Lihat `docs/RELEASE_STATUS_KASIR.md` (keputusan 47).

## [1.2.0] - 2026-11-30

Fitur baru: **Pembagian Keuntungan** di menu Kalkulator (`/tools/pembagian-keuntungan`). Halaman ini menghitung HPP per porsi dari bahan, lalu menentukan harga jual.

- Bahan: nama, satuan, dan harga per satuan. Kenaikan harga bahan langsung menghitung ulang semua produk yang memakainya. Sebelum disimpan, pratinjau menampilkan dampak ke HPP, harga jual, dan laba. Riwayat harga disimpan untuk 20 perubahan terakhir.
- Resep: jumlah pakai setiap bahan, jumlah porsi per resep, dan biaya lain per resep (kemasan, listrik, dan lainnya). Maksimal 30 bahan per resep.
- Keuntungan: tambah nominal (Rp), persen dari HPP, atau harga jual tetap. Harga nominal dan persen dibulatkan ke atas ke Rp 100, Rp 500, atau Rp 1.000 terdekat.

Fitur baru: **foto produk**. Pilih foto dari pemilih berkas, lalu foto diperkecil dan disimpan sebagai WebP. Di Android, pemilih ini membuka pemilih sistem. Galeri di dalam aplikasi yang menampilkan semua foto di HP belum tersedia.

Data disimpan di database lewat pengaturan aplikasi, tanpa migrasi skema. Tidak ada perubahan perilaku modul lain.

Status: `npm test` 78 dari 78 lulus. Lint, build, `go build`, `go vet`, dan `go test ./...` lulus. Uji browser 15 dari 15 lulus terhadap backend dev. Belum dibangun APK dan belum diuji di perangkat. Lihat `docs/RELEASE_STATUS_KASIR.md` (keputusan 44 sampai 46).

## [1.1.7] - 2026-11-30

Dokumen arsip tidak lagi dipublikasikan. Sebelas berkas arsip di `docs/` (status 0.23.0 sampai 0.27.0, `SECURITY_STATUS-*`, `ACCOUNTING_EXPANSION_STATUS`, `MIGRATION_REPORT`, `CONTRACTS-0.21`, dan `v0.19-security-migration-plan`) di-ignore lewat `.gitignore` dan dikeluarkan dari index Git. Berkasnya tetap ada di folder lokal, tetapi tidak ikut di-commit dan tidak masuk zip.

Dokumen yang tetap dipublikasikan: `README.md`, `CHANGELOG.md`, `LICENSE`, `docs/RELEASE_STATUS_KASIR.md`, `docs/RELEASE_STATUS_1.0.0.md`, `docs/RELEASE_STATUS_0.25.0.md` (dibaca tes `integration-contract`), `docs/UI_AUDIT_1.0.0.md`, dan `docs/kasir-schema.md`.

Tidak ada perubahan perilaku aplikasi.

## [1.1.6] - 2026-11-30

Perbaikan struktur dokumen. Root repo sekarang hanya berisi `README.md`, `CHANGELOG.md`, dan `LICENSE`. Dokumen status rilis dan arsip (13 berkas, termasuk `RELEASE_STATUS_KASIR.md`) dipindah ke `docs/`. Tidak ada perubahan perilaku aplikasi.

Referensi di README, CHANGELOG, tes `integration-contract`, dan komentar kode diperbarui ke path baru. Aturan penomoran versi dan zip dicatat di `docs/RELEASE_STATUS_KASIR.md` (keputusan 41 dan 42).

Status: `npm test` 65 dari 65 lulus, `npm run lint` dan `npm run build` lulus. Go tidak dijalankan ulang di sandbox ini karena toolchain tidak tersedia. Belum dibangun APK.

## [1.1.5] - 2026-11-30

Sistem lisensi dan langganan dihapus. AccuPro sekarang gratis dengan semua fitur terbuka, tanpa aktivasi. Yang dihapus: gerbang lisensi di backend dan frontend, halaman aktivasi dan daftar harga (`/pricelist`), kartu lisensi dan tombol perpanjang di Pengaturan, banner lisensi berakhir di Beranda, pengingat lisensi di notifikasi, serta kunci publik yang ditanam lewat CI (`ACCU_PUBLIC_KEY_HEX`, `gen_key.go`, `cmd/keygen`, `cmd/mint_license`). Tabel `license_state` tetap ada di skema lama karena migrasi tidak diubah, tetapi tidak dipakai lagi.

Pengaturan menampilkan "Gratis, tanpa langganan". PIN tetap opsional. ID paket `com.prixmastudio.accupro` tidak berubah.

Status: belum dibangun APK dan belum diuji di perangkat. Lihat `docs/RELEASE_STATUS_KASIR.md`.

## [1.1.4] - 2026-11-30

Tampilan kini responsif untuk tablet dan Chromebook. Di layar 1024 px ke atas, sidebar tetap terlihat di kiri dan tombol ☰ disembunyikan. Di bawah itu, sidebar tetap berupa drawer. Lebar konten bertambah di layar md dan xl. Menu Cepat di layar lebar tampil sebagai grid yang membungkus, bukan strip yang terpotong. Layout kasir dua kolom mulai dari xl. Ponsel tidak berubah.

Status: belum diuji di tablet atau Chromebook sungguhan. Pengujian dilakukan di Chromium headless dengan respons backend yang di-mock. Lihat `docs/RELEASE_STATUS_KASIR.md`.

## [1.1.3] - 2026-11-30

Menu Toko kini berada di sidebar utama sebagai beberapa item di bawah seksi "Toko": Kasir, Produk & stok, Riwayat transaksi, Shift & kas, Pelanggan & piutang, Laporan kasir, dan Pengaturan toko. Tiap halaman punya rute sendiri di bawah `/shop`. Rute `/kasir` tidak ada dan label "Mode toko" dihapus.

Setiap halaman Toko punya banner WebP sendiri (dibuat ulang dari enam gambar yang diunggah pengguna). Banner Pengaturan dibuat dengan generator, bukan dari unggahan. Wallpaper dan logo sumber PNG di `src` diganti WebP.

Kode backend Toko dipindah ke paket `internal/shop` dan perintahnya ke `handlers/shop_commands.go`. Perilaku tidak berubah. Paket `services` tinggal 17 berkas (dari 36 termasuk tes), dan logika pembukuan dan persediaan tetap satu implementasi lewat `services/shop_bridge.go`.

Status: belum diuji di perangkat, belum dibangun APK, dan ESC/POS Bluetooth, plugin Android, backup v27, serta tes beban belum dikerjakan. Lihat `docs/RELEASE_STATUS_KASIR.md`.

## [1.1.2] - 2026-11-30

Kasir di `/shop` kini memiliki UI untuk semua fitur backend yang sudah ada: barcode paket, harga grosir (maks 3 tier), promo, kategori, pelanggan, pembayaran CREDIT (piutang), keranjang tahan, retur sebagian, shift dan kas, laporan kasir, serta pengaturan dan PPN (nonaktif secara default).

Status: belum diuji di perangkat, belum dibangun APK, dan ESC/POS Bluetooth, plugin Android, backup v27, serta tes beban belum dikerjakan. Lihat `docs/RELEASE_STATUS_KASIR.md`.

## [1.1.0] - 2026-11-30

Modul Toko/Kasir masuk di 1.1.0 dalam kondisi **sebagian**. Belum semua fitur brief selesai, dan belum ada APK yang dibangun atau diuji di perangkat. Lihat `docs/RELEASE_STATUS_KASIR.md` untuk status per milestone.

### Added
- Migrasi skema v16 (aditif): tabel kasir untuk kategori, pelanggan, shift, produk, barcode, harga grosir, promo, aturan pajak, penjualan, pembayaran, retur, keranjang tahan, kas shift, dan pergerakan stok kasir. Lihat `docs/kasir-schema.md`.
- Cadangan `accupro-go-v21.enc.pre-v16.bak` dibuat satu kali sebelum upgrade dari skema di bawah v16. Cadangan tidak pernah ditimpa.
- Layanan backend kasir: produk dengan validasi, stok masuk, penjualan dengan idempotensi dan jurnal, riwayat, dan pembatalan penjualan dengan pemulihan stok FIFO.
- Layar kasir di menu Toko / Kasir (rute `/shop`): pencarian dan scan barcode, keranjang, diskon total, pembayaran multi-metode (tunai, transfer, QRIS, kartu debit), riwayat dengan pembatalan, serta produk dan stok masuk.

### Changed
- Rute `/shop` sekarang menampilkan kasir, bukan halaman Coming Soon. Tautan "Toko / Kasir" di sidebar (saat mode toko aktif) membuka `/shop`.
- Refaktor internal `PostInventory` menjadi helper yang dipakai ulang. Pesan galat dan urutan pengecekan tidak berubah.

### Not yet available
- Struk ESC/POS, cetak Bluetooth, kamera scan, backup v27, retur, shift, pelanggan, piutang, PPN aktif, metode kredit, harga grosir, promo, dan kategori.

## [1.0.0] - 2026-11-30

### Added
- Layar Toko/Kasir yang menyatakan status **Coming Soon** secara jelas, dengan akses cepat ke Jurnal dan Profil Usaha.

### Improved
- Seleksi teks biasa dan drag gambar dinonaktifkan di seluruh aplikasi. Kolom yang dapat diedit, kode yang memang perlu disalin, dan tombol salin eksplisit tetap berfungsi.
- Em dash di teks aplikasi diganti dengan tanda baca yang sesuai; tanda hubung biasa pada kata dan rentang tetap dipertahankan.
- Metadata Android diperbarui ke versionName `1.0.0` dan versionCode `1000000`.
- Kunci publik lisensi diinjeksi dari GitHub Actions, di-XOR saat code generation, lalu dikompilasi ke Go mobile binary. APK tidak lagi membawa `accu_public_key.hex` sebagai Android asset.
- Dialog konfirmasi milik aplikasi dan kontrol tanggal/bulan/jam/pilihan/checkbox dibuat konsisten dengan UI AccuPro; permission, biometrik, pemilih dokumen, dan aplikasi eksternal tetap memakai layar milik OS/browser. Detail audit: [docs/UI_AUDIT_1.0.0.md](docs/UI_AUDIT_1.0.0.md).

### Retained
- Sampah pembukuan, pemulihan, penghapusan permanen, penanganan catatan terkait, dan pilihan masa simpan 3/7/15/30 hari dengan default 30 hari.

### Release gate
- APK bertanda tangan, tes Go/CI, instalasi perangkat, dan uji kompatibilitas upgrade masih menunggu verifikasi. Tag `v1.0.0` akan menjalankan workflow Android dan menyiapkan draft release setelah build sukses.

## [0.27.0] — Source checkpoint; APK belum dibangun

### Added
- Sampah pembukuan di Setelan dengan pemulihan, penghapusan permanen per catatan, dan aksi Kosongkan Sampah. Jurnal/subbuku yang terkait dipindahkan dan dipulihkan sebagai satu kelompok; data aktif, laporan, saldo, dan pengingat tidak menghitung catatan yang sedang di Sampah.
- Masa simpan 3, 7, 15, atau 30 hari (default 30 hari) memakai pemilih kustom AccuPro, bukan popup native Android. Catatan yang melewati tanggal kedaluwarsa dihapus permanen dalam transaksi saat aplikasi menjalankan perintah backend berikutnya; pengaturan baru tidak mengubah tanggal kedaluwarsa item yang sudah ada.
- Aksi pindahkan ke Sampah untuk jurnal, invoice/tagihan dan piutang/utang, riwayat payroll/karyawan, pajak UMKM, stok/mutasi, aset/penyusutan, kas kecil, anggaran, dan rekonsiliasi bank. Jurnal periode tertutup, saldo awal terposting, dan transaksi bank terkunci ditolak.
- Snapshot terenkripsi v26 menyertakan pengaturan Sampah, item, dan tautan jurnal; snapshot v25/v24/v23 serta backup v0.20 tetap diterima. Import versi lama menginisialisasi masa simpan 30 hari.

### Improved
- Transisi antarrute dan perubahan langkah tur kini memakai animasi singkat; animasi dapat dikurangi melalui preferensi reduced-motion sistem.
- Tombol Back Android dan Escape mengutamakan aksi UI yang paling baru (dialog, menu, tur), lalu navigasi riwayat/beranda, sehingga aplikasi tidak langsung keluar secara tak terduga.

### Validation notes
- Frontend tests, lint, dan build berjalan; tes Go dan build APK belum dapat dijalankan pada lingkungan checkpoint ini.

## [0.26.0] — Belum dirilis

### Added
- Tur interaktif menyorot modul utama pembukuan, laporan, operasional, alat, pengaturan, dan bantuan; jumlah langkah mengikuti daftar fitur dan progresnya dinamis. Bubble membatasi interaksi latar, menyediakan **Lewati** dan **Lewati semua**, hanya muncul sekali, serta dapat diputar ulang dari Bantuan.
- Pengingat lokal Android untuk sisa invoice/piutang dan tagihan/utang dari SQLite, masa berlaku lisensi, serta waktu membuat cadangan pembukuan manual. Jadwal jatuh tempo awal pukul 09.00 pada H-1 dan hari jatuh tempo; pengguna dapat memilih H-7/H-3/H-1/hari-H, jam, jenis AR/AP, jadwal lisensi, dan interval pengingat cadangan.
- Privasi pengingat mengikuti kunci aplikasi: isi notifikasi disamarkan ketika AccuPro terkunci, lalu ringkasan kategori/tanggal/total tampil saat terbuka; nama pelanggan/pemasok tidak dimasukkan ke teks notifikasi. Mengetuk notifikasi membuka halaman terkait dan tetap melewati gate PIN/biometrik.

### Notes
- Notifikasi berjalan lokal/offline dan memerlukan izin notifikasi Android. Akses alarm tepat bersifat opsional; jika tidak diizinkan, Android dapat menunda waktu tampil. Fitur ini bukan push/cloud, dan pengingat cadangan tidak membuat cadangan otomatis.

## [0.25.0] — 2026-11-30

### Connected
- Tahun fiskal dan rancangan saldo awal kini tersimpan di Go SQLite. Pengguna dapat mengimpor rancangan browser lama secara eksplisit, memeriksa pratinjau, lalu mem-posting satu jurnal saldo awal per tahun; laporan dan Buku Besar ikut memakai jurnal tersebut.
- Payroll PPh 21 memakai profil PTKP per tahun dan mendukung pegawai yang mulai/berhenti bekerja di tengah tahun jika status pajak subjektifnya mencakup setahun. Masa terakhir direkonsiliasi dengan Pasal 17; kelebihan pemotongan biasa dapat dijurnal sebagai refund pegawai ke akun aset piutang/lebih bayar.
- PTKP, bulan mulai, dan cakupan status pajak dikunci setelah posting pada tahun itu; profil tahun lain terpisah. Penghasilan pemberi kerja lain tidak digabung; status pajak parsial, koreksi pasca-masa-final, dan mode manual memerlukan tinjauan manual.
- Saldo awal dibatasi ke akun Neraca, memakai tanggal pertama bulan fiskal, dilindungi fingerprint dan kunci posting satu kali, serta ikut dalam backup SQLite/.apbak.

### Improved
- Panduan Payroll/PPh 21 membedakan kewajiban hukum pengembalian pemotongan biasa dari batas produk. DTP 2026 (PMK 105/2025 dan skema khusus PMK 6/2026) belum dihitung/dilaporkan; perlakuan lebih-bayar DTP tidak disamakan dengan refund biasa.
- Panduan UMKM ditinjau ulang terhadap PP 20/2026: agregasi omzet untuk uji kelayakan, pengecualian, Rp500 juta bagi orang pribadi, transisi 2026, dan tidak adanya integrasi setor/lapor DJP dijelaskan lebih eksplisit.
- PIN recovery kini menerbitkan kode pemulihan baru dan menonaktifkan biometrik lama. Android memakai `BIOMETRIC_STRONG` melalui `BiometricPrompt` dengan cipher per-pemakaian Android Keystore dan PIN fallback; `FLAG_SECURE` menghalangi screenshot/pratinjau recent-app. Proteksi biometrik khusus untuk aksi sensitif belum tersedia.
- Halaman Backup & Restore membedakan JSON browser dari database SQLite terenkripsi dan menyediakan tautan langsung ke backup pembukuan. Snapshot portabel memakai format v25, mencakup profil status pajak dan refund payroll, menerima snapshot v24/v23 serta backup v0.20.

## [0.24.0] — 2026-11-30

### Connected
- Halaman utama Invoice dan Tagihan kini memakai subledger AR/AP Go SQLite yang sama dengan Piutang/Utang; transaksi dan pembayaran mem-post jurnal, sehingga akun, Buku Besar, dan laporan ikut terbarui.
- Statistik dan pengingat jatuh tempo membaca item Piutang/Utang dari SQLite; data lama hanya ditampilkan sebagai arsip baca-saja dan tidak diimpor tanpa pemetaan akun/tanggal.
- Bridge web menggunakan URL same-origin `/api/invoke` dengan proxy Vite ke Go, bukan panggilan langsung browser ke localhost.

### Changed
- Wallpaper operasi hijau/teal diubah ke palet biru agar konsisten dengan tema AccuPro.

## [0.23.1] — 2026-11-30

### Fixed
- Pemilihan periode bulan kini memakai popup AccuPro dengan pilihan bulan/tahun dan aksi Hapus, Batal, serta Setel; tidak lagi membuka picker native Android yang tampil berbeda.
- Pilihan pada dialog `Select` tidak lagi memfokuskan kolom pencarian saat popup dibuka. Keyboard hanya muncul setelah pengguna menekan tombol **Cari pilihan**.
- Animasi item sidebar yang muncul satu per satu dihapus; drawer tetap bergeser sebagai satu panel.
- Header halaman tidak lagi memakai satu wallpaper yang sama. Tiga wallpaper lokal dibagikan per kelompok modul agar tampil lebih beragam tanpa satu gambar baru untuk setiap kartu.

### Improved
- Popup dan dialog memakai animasi spring/pop singkat, dengan dukungan preferensi reduced-motion sistem.

## [0.23.0] — 2026-11-30

### Added
- Backend akuntansi offline Go + SQLite murni-Go, modul pajak dan payroll, migrasi additive, backup, serta integrasi laporan.
- Pemindahan runtime Android ke Capacitor + Go dan penghapusan backend Rust/Tauri.
