# Changelog

All notable changes to AccuPro are documented here.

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
