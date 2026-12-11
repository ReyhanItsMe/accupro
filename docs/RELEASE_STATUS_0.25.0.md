# AccuPro 0.25.0 — source checkpoint

**Status: source checkpoint only, not an APK or production release.** Source metadata: `versionName 0.25.0`, `versionCode 250000`, `applicationId com.prixmastudio.accupro`.

## Scope completed in source

### Tahun Buku — saldo awal masuk ke pembukuan
- Awal periode fiskal dan rancangan per tahun disimpan di Go/SQLite.
- Saldo awal dibatasi pada akun Neraca aktif dan wajib seimbang; pratinjau menampilkan tanggal dan fingerprint.
- Konfirmasi membuat satu jurnal SQLite. Posting ganda/pratinjau usang ditolak; jurnal masuk ke Buku Besar dan Neraca. Perubahan bulan awal fiskal dikunci setelah saldo awal diposting.
- Rancangan browser lama hanya diimpor secara eksplisit setelah pemetaan akun. Rollover otomatis belum tersedia.

### Payroll — mulai/berhenti kerja dan lebih potong
- Profil PTKP per tahun pajak mencatat bulan kerja pada pemberi kerja dan apakah kewajiban pajak subjektif mencakup satu tahun kalender. Lama bekerja yang lebih pendek didukung jika status pajak memang mencakup setahun; status subjek pajak parsial ditolak untuk hitung otomatis. Ini batas produk, bukan pernyataan bahwa aturan pajak parsial tidak ada.
- Posting otomatis berurutan sejak bulan mulai; bulan terakhir memakai rekonsiliasi Pasal 17. Hasil negatif memerlukan akun aset piutang/lebih bayar PPh 21 dan dicatat sebagai refund pada jurnal/pembayaran bersih. Profil PTKP, bulan mulai, dan cakupan status pajak terkunci setelah posting; bulan akhir hanya bisa diubah sebelum masa terakhir diposting.
- **Kewajiban hukum biasa:** PMK 168/2023 mengatur pengembalian kelebihan potong kepada pegawai dan pemberian bukti potong, paling lambat akhir bulan berikutnya setelah masa pajak terakhir. Aplikasi hanya mencatat jurnal; tidak mentransfer refund, menerbitkan bukti potong, menyetor, atau melapor. Penghasilan pemberi kerja lain tidak dikonsolidasikan; koreksi pasca-masa-final dan mode manual tidak menjadi sumber rekonsiliasi otomatis.
- **DTP adalah aturan khusus, bukan pemotongan biasa:** PMK 105/2025 berlaku hanya untuk pemberi kerja/pegawai yang memenuhi kriteria khusus pada 2026. Kelebihan PPh 21 DTP tidak dikembalikan ke pegawai; kelebihan DTP pemberi kerja tidak dapat direstitusi atau dikompensasikan. PMK 6/2026 adalah skema khusus PPh 21 DTP peserta pemagangan lulusan perguruan tinggi, bukan perubahan umum untuk pegawai. AccuPro belum menghitung atau melaporkan DTP; jangan pakai refund otomatis seolah skema DTP dimodelkan.

### Pajak UMKM — PP 20/2026 dan batas produk
- PP 20/2026 berlaku sejak 22 April 2026, mempertahankan tarif 0,5% serta batas peredaran bruto Rp4,8 miliar, dan mengubah kategori/tes kelayakan. Bagian omzet usaha kumulatif hingga Rp500 juta tidak dikenai PPh final hanya untuk WP orang pribadi yang memenuhi syarat; bukan jatah per toko dan bukan fasilitas untuk jasa pekerjaan bebas atau badan.
- Untuk uji Rp4,8 miliar, PP 20/2026 menggunakan total peredaran bruto tahun pajak sebelumnya dari usaha dan jasa pekerjaan bebas (final/nonfinal, termasuk penghasilan luar negeri), sebelum potongan. Pada kondisi yang ditentukan, omzet suami/istri (termasuk anak belum dewasa) dan Perseroan Perorangan yang didirikan WP/pasangan turut digabung. Ini hanya tes kelayakan; pajak masing-masing subjek tetap dihitung sendiri.
- Kode mencakup ketentuan historis, tanggal efektif, dan transisi Tahun Pajak 2026 bagi kategori yang ditentukan. Calculator hanya mendukung WP orang pribadi; pengguna harus memasukkan agregat tahun sebelumnya dan omzet usaha yang memenuhi syarat secara manual. Produk tidak mengumpulkan atau memverifikasi sumber omzet, status, pengecualian, dan kelayakan secara otomatis. Penghitungan akrual lokal bukan jurnal penjualan; bayar/lapor DJP belum terintegrasi.

### Backup & Restore
- Halaman memisahkan backup JSON browser dari database Go/SQLite. JSON browser tidak berisi jurnal SQLite; gunakan snapshot lokal atau ekspor portabel `.apbak` untuk pembukuan.
- Snapshot lokal dienkripsi dengan kunci perangkat dan terikat perangkat; ekspor portabel `.apbak` dienkripsi dengan kode pemulihan. Backup browser, database internal, dan ekspor portabel bukan format yang saling dapat menggantikan.
- Auto-backup, scheduler latar, dan cloud belum aktif. Penghapusan/uninstall tanpa ekspor portabel yang dapat dipulihkan berisiko menghilangkan akses ke data.

### Biometrik dan keamanan Android
- Android memakai `BiometricPrompt` dengan authenticator `BIOMETRIC_STRONG` dan cipher AES/GCM per-pemakaian yang terikat kunci Android Keystore. PIN diwajibkan saat mengaktifkan biometrik dan tetap tersedia sebagai cara masuk lain. Kunci biometrik adalah bukti autentikasi untuk membuka aplikasi, **bukan** kunci pembukuan.
- Perubahan sidik jari/wajah yang membatalkan kunci meminta masuk dengan PIN dan aktivasi ulang. Reset PIN menerbitkan kode pemulihan baru dan mematikan biometrik; penghapusan kunci biometrik dilakukan sebaik mungkin.
- Jika biometrik aktif, layar kunci otomatis meminta sidik jari/wajah saat AccuPro dibuka kembali atau kembali ke depan setelah terkunci. Memilih “Gunakan PIN” pada prompt beralih ke formulir PIN dan tidak memunculkan prompt otomatis lagi sampai kunci berhasil dibuka lalu terkunci kembali; tombol biometrik manual tetap tersedia untuk mencoba lagi.
- Pemeriksaan terbaru menolak menampilkan layar biometrik jika layar AccuPro sedang ditutup, serta menangani kegagalan kesiapan HP, kunci, dan layar verifikasi dengan pesan yang meminta pengguna mencoba PIN. Ini langkah pencegahan; penyebab aplikasi sebelumnya tertutup sendiri belum terkonfirmasi karena belum ada catatan kerusakan Android.
- `FLAG_SECURE` mencegah tangkapan layar dan pratinjau AccuPro di daftar aplikasi terbaru. Biometrik untuk menyetujui transaksi belum tersedia. Perlindungan ini belum diuji pada perangkat/emulator.

## Perubahan penyimpanan dan kompatibilitas

- Schema SQLite terbaru: v14 (kolom status kewajiban pajak subjektif tahunan).
- Snapshot portabel terbaru: v25; menerima snapshot v24/v23 dan format backup v0.20. Informasi modul yang tidak ada pada snapshot lama tidak dapat dipulihkan darinya.
- SQLite Go disimpan sebagai citra terenkripsi AES-GCM, bukan SQLCipher. Upgrade tidak membuka atau mengonversi database SQLCipher lama; jalur migrasi meminta ekspor `.apbak` v0.20. Uji file asli dari perangkat dan upgrade/restore di perangkat belum dilakukan.

## Rujukan resmi yang diperiksa (30 November 2026)

- [PP 20/2026 — naskah resmi JDIH Kemenkeu](https://jdih.kemenkeu.go.id/api/download/d057ff82-50e7-4127-b66b-f704a36f071d/2026pp020.pdf); [halaman dokumen JDIH](https://jdih.kemenkeu.go.id/dok/pp-20-tahun-2026/files).
- [Penjelasan agregasi PP 20/2026 — Opini Kemenkeu](https://opini.kemenkeu.go.id/pages/read/pp-20-tahun-2026-memahami-agregasi-omzet-dalam-pph-final-umkm); [penjelasan DJP mengenai fasilitas Rp500 juta dan perubahan PP 20/2026](https://www.pajak.go.id/en/node/119950).
- [PMK 168/2023 — pedoman PPh 21 biasa](https://jdih.kemenkeu.go.id/dok/pmk-168-tahun-2023/summary); [PP 58/2023 — tarif PPh 21](https://jdih.kemenkeu.go.id/api/download/e47c3fc4-a912-4bf1-bcad-335fee3f71f8/2023pp058.pdf).
- [PMK 105/2025 — DTP stimulus ekonomi 2026](https://jdih.kemenkeu.go.id/dok/pmk-105-tahun-2025/summary); [PMK 6/2026 — DTP untuk peserta pemagangan lulusan perguruan tinggi](https://jdih.kemenkeu.go.id/dok/pmk-6-tahun-2026/summary).

Pemeriksaan ini menjadi dasar untuk **petunjuk dan batas produk**, bukan pendapat hukum atau pengesahan kalkulasi pajak. Kondisi wajib pajak khusus dan perubahan regulasi perlu diverifikasi dengan DJP/konsultan pajak sebelum digunakan.

## Validasi lokal terakhir — 30 November 2026

- `npm test` — lulus, 28/28 tes. Termasuk kontrak prompt biometrik otomatis saat aplikasi terkunci dan fallback “Gunakan PIN”.
- `npm run lint` — lulus.
- `npm run build` — lulus; paket web siap disalin ke Android.
- `npx cap sync android` — lulus; aset terbaru disalin dan plugin Android diperbarui.
- `git diff --check` — lulus.
- Source ZIP berisi 247 file proyek dan diperbarui setelah perubahan ini; isinya bukan APK atau paket siap rilis.
- `.github/workflows/build-apk.yml` dapat membuat draf APK bertanda tangan setelah berhasil di branch `main`; workflow belum dijalankan dari checkpoint ini dan bergantung pada secret CI yang belum diverifikasi.
- `./gradlew :app:assembleDebug` — belum berhasil. Percobaan pertama berhenti saat mengunduh pustaka karena sambungan TLS ke Maven Central gagal; percobaan ulang membuat daemon Gradle berhenti mendadak (penyebabnya belum diketahui). Lingkungan ini hanya menyediakan JDK 11, sedangkan Android Gradle Plugin 8.7.2 memerlukan JDK 17. Android SDK juga belum ditemukan atau dikonfigurasi (`ANDROID_HOME`, `ANDROID_SDK_ROOT`, dan `android/local.properties` tidak tersedia). Belum ada APK.
- `go test ./...` tidak dijalankan; Go tidak tersedia di lingkungan ini.

Pemeriksaan JavaScript tidak menggantikan kompilasi Android/Kotlin atau uji di HP. Perbaikan kompilasi sebelumnya kini memeriksa hasil bukti biometrik dengan `proof.isNotEmpty()`; tes kontraknya lulus, tetapi kompilasi Android belum berhasil diulang.

## Belum diverifikasi

Penyebab aplikasi tertutup saat biometrik diaktifkan belum diketahui dan perbaikannya belum teruji di HP. Belum ada build Gradle/APK yang berhasil, tanda tangan rilis, uji biometrik, uji perubahan sidik jari/wajah, uji privasi tangkapan layar, uji pemulihan data, atau log kerusakan Android yang dapat dianalisis. Jangan anggap checkpoint ini siap rilis atau menghapus data aplikasi sebelum file cadangan benar-benar dapat dipulihkan.
