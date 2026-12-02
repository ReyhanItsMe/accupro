# AccuPro 0.23.0 — status source checkpoint

> Arsip status checkpoint 0.23.0; pembaruan UI 0.23.1 dan koneksi modul 0.24.0 dan saldo awal fiskal 0.25.0 dicatat di [CHANGELOG.md](CHANGELOG.md) dan [RELEASE_STATUS_0.25.0.md](RELEASE_STATUS_0.25.0.md).

**Bukan APK/rilis produksi.** Tidak ada build Gradle lokal, run GitHub Actions 0.23.0, uji tanda tangan APK, SAF, biometrik, maupun upgrade perangkat dalam checkpoint ini.

## Dikerjakan

- Modul #8: PPh 21 TER A/B/C untuk pegawai tetap satu tahun penuh dan rekonsiliasi Desember; status PTKP dan kontribusi pensiun karyawan disimpan SQLite, pajak terhubung ke jurnal payroll. Preview sebelum posting, tidak menghitung kasus di luar cakupan secara diam-diam.
- Modul #8: PPh final UMKM orang pribadi 0,5% berbasis omzet bruto kumulatif per tahun, bebas Rp500 juta pertama, pengaturan jenis WP/omzet tahun sebelumnya/tahun pajak dan aturan historis vs PP 20/2026 bertanggal dan bersumber; peringatan Rp4,8 miliar; jurnal akrual pajak positif.
- Migrasi SQLite v12 aditif. Snapshot terenkripsi internal/portabel sekarang mencakup detail seluruh tabel keuangan melalui v12, termasuk modul #8, dan mempertahankan impor snapshot lama v0.20. Tests round-trip import portabel baru lintas database dengan payroll/tax dan cek integritas database.
- Folder `src-tauri/`, workflow Rust/Tauri, script scaffold dan dependensi Tauri dihapus. Pemilih file Android dan pembuka tautan menggunakan plugin Capacitor yang sudah ada; `src/services/tauriBridge.js` masih nama facade **kompatibilitas impor**, bukan backend Rust. ID APK tetap `com.prixmastudio.accupro`, `versionName=0.23.0`, `versionCode=230000`. CI push ke main dikonfigurasi membuat draft Release hanya setelah signing dan upload berhasil.

## Diuji lokal

Go 1.25: `GOMEMLIMIT=256MiB go test -p 2 ./...`, Go vet services/db, cross-build Android arm64 Go lulus. Frontend ESLint, 15/15 Node tests (tes Rust lama dihapus karena sumbernya dihapus), Vite build lulus. Tidak ada APK yang dihasilkan.

## Batasan penting

- PPh 21 tidak mendukung pegawai bekerja sebagian tahun, pemotongan pajak negatif/pengembalian pada Desember, komponen penghasilan kompleks atau perubahan PTKP setelah payroll diposting. Potongan manual lama tetap ada tetapi tidak boleh dicampur ke rekonsiliasi otomatis. Periksa dengan konsultan pajak sebelum laporan resmi.
- UMKM hanya WP orang pribadi; pengguna wajib memverifikasi eligibilitas, omzet bruto gabungan tahun sebelumnya (termasuk pasangan/PT perorangan yang relevan), dan mengecualikan pekerjaan bebas. Tahun historis sebelum 22 April 2026 memakai batas 7 tahun, dengan peralihan Tahun Pajak 2026 untuk masa fasilitas yang berakhir 2024/2025; aturan setelahnya tidak memakai batas 7 tahun. Engine bulanan memilih PP 20/2026 untuk masa April 2026 karena masa berakhir setelah tanggal berlaku 22 April dan menampilkan peringatan konsultasi—ini bukan putusan pajak individual. Tidak membuat SPT atau bukti bayar, tidak memverifikasi DJP, tidak mengimpor omzet dari jurnal penjualan secara otomatis.
- Backup baru diuji sebagai snapshot/portable Go lintas database secara lokal; **belum** diverifikasi terhadap ekspor asli v0.20 pada perangkat. Format v0.20 tak bisa memulihkan modul v12 yang belum pernah ada. Backup JSON browser tetap terpisah dari pembukuan SQLite.
- Modul kasir placeholder. Pembukuan modul lain memiliki batasan yang tercatat pada checkpoint sebelumnya (mis. AR/AP browser lama belum diimpor, inventory cash-only, aset tanpa disposal). APK/update perangkat dan hasil GitHub CI tidak diketahui.

Sumber resmi: [PP 58/2023 (TER)](https://jdih.kemenkeu.go.id/api/download/e47c3fc4-a912-4bf1-bcad-335fee3f71f8/2023pp058.pdf), [DJP Buku PPh 21/26 tabel 6.2–6.4](https://static.pajak.go.id/download/kalkulator/Buku_PPh2126_Release_20240108.pdf), [PMK 168/2023](https://jdih.kemenkeu.go.id/api/download/e60a82e0-b218-40f5-9d18-b924aa1e11ce/2023pmkeuangan168.pdf), [PP 20/2026](https://jdih.kemenkeu.go.id/api/download/d057ff82-50e7-4127-b66b-f704a36f071d/2026pp020.pdf).
