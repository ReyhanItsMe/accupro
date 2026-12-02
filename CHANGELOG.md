# Changelog

All notable changes to AccuPro are documented here.

## [1.0.0] - 2026-11-30

### Added
- Layar Toko/Kasir yang menyatakan status **Coming Soon** secara jelas, dengan akses cepat ke Jurnal dan Profil Usaha.

### Improved
- Seleksi teks biasa dan drag gambar dinonaktifkan di seluruh aplikasi. Kolom yang dapat diedit, kode yang memang perlu disalin, dan tombol salin eksplisit tetap berfungsi.
- Em dash di teks aplikasi diganti dengan tanda baca yang sesuai; tanda hubung biasa pada kata dan rentang tetap dipertahankan.
- Metadata Android diperbarui ke versionName `1.0.0` dan versionCode `1000000`.
- Kunci publik lisensi diinjeksi dari GitHub Actions, di-XOR saat code generation, lalu dikompilasi ke Go mobile binary. APK tidak lagi membawa `accu_public_key.hex` sebagai Android asset.
- Dialog konfirmasi milik aplikasi dan kontrol tanggal/bulan/jam/pilihan/checkbox dibuat konsisten dengan UI AccuPro; permission, biometrik, pemilih dokumen, dan aplikasi eksternal tetap memakai layar milik OS/browser. Detail audit: [UI_AUDIT_1.0.0.md](UI_AUDIT_1.0.0.md).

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
