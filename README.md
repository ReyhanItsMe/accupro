# AccuPro 1.17.10

React/Vite + Capacitor Android + Go offline (`modernc.org/sqlite`, tanpa CGO). **Tidak ada lagi backend Rust maupun folder `src-tauri/` dalam source ini.** Android memakai applicationId `com.prixmastudio.accupro`, versionName `1.0.0`, dan versionCode `1000000`. Rilis ini mempertahankan Sampah pembukuan dengan pemulihan dan penghapusan berjangka, serta menambahkan pembatasan seleksi teks/gambar dan layar Toko/Kasir berstatus **Coming Soon**. Sistem lisensi sudah dihapus; semua fitur gratis.

**Status rilis:** paket source v1.0.0 disiapkan, tetapi APK bertanda tangan belum dibangun atau diuji di perangkat. Push tag `v1.0.0` menjalankan CI untuk membangun APK dan menyiapkan draft GitHub Release. Jangan publikasikan sebelum pemeriksaan CI, instalasi, dan kompatibilitas upgrade selesai. Lihat [catatan status rilis 1.0.0](docs/RELEASE_STATUS_1.0.0.md), [audit UI 1.0.0](docs/UI_AUDIT_1.0.0.md), dan [CHANGELOG.md](CHANGELOG.md).

## Penting sebelum upgrade

Tidak ada APK yang dibangun/diuji pada perangkat dalam checkpoint ini. ID paket dan sertifikat signing yang sama **tidak** membuat Go dapat membaca database SQLCipher lama. Gerbang migrasi memerlukan `.apbak` v0.20 dan kode pemulihannya; kompatibilitas dengan ekspor asli perangkat belum dibuktikan. **Jangan hapus data/aplikasi lama; ekspor dan uji pemulihan sebelum memasang versi baru.** PIN lama tidak ikut impor. PIN opsional; tanpa PIN aplikasi langsung terbuka. Aplikasi gratis, tanpa langganan, dan bekerja offline.

## Fitur pajak (fitur 0.23.0)

- PPh 21 pegawai tetap: profil PTKP, masa kerja, dan pernyataan bahwa kewajiban pajak subjektif mencakup satu tahun kalender disimpan per tahun pajak. Kerja boleh dimulai/berakhir di tengah tahun selama status subjek pajaknya memang mencakup setahun; kedua hal itu bukan konsep yang sama. Untuk status pajak yang hanya sebagian tahun, aplikasi memblokir hitung otomatis dan menyarankan hitung manual/tinjauan ahli—ini batas produk, bukan pengganti aturan pajak. Posting otomatis harus berurutan sejak bulan mulai. TER menurut PP 58/2023 berlaku sebelum masa terakhir; masa terakhir memakai rekonsiliasi Pasal 17 sesuai PMK 168/2023 atas penghasilan pada pemberi kerja yang dicatat, biaya jabatan 5% maksimal Rp500 ribu per bulan kerja (maksimal Rp6 juta), dan iuran pensiun yang memenuhi syarat. Untuk pemotongan biasa, selisih negatif dibukukan sebagai refund melalui akun aset piutang/lebih bayar dan menambah pembayaran bersih; pemotong tetap wajib mengembalikan kelebihan beserta bukti potong paling lambat akhir bulan berikutnya setelah masa pajak terakhir. Aplikasi hanya membuat jurnal—tidak mentransfer uang, menerbitkan bukti potong, menyetor, atau melaporkan ke DJP. Kelebihan PPh 21 DTP tunduk aturan berbeda: menurut PMK 105/2025, tidak dikembalikan ke pegawai dan kelebihan DTP pemberi kerja tidak dapat direstitusi/kompensasi; PMK 6/2026 adalah skema khusus pemagangan lulusan perguruan tinggi. Aplikasi belum menghitung atau melaporkan DTP. PTKP, bulan mulai, dan cakupan status pajak dikunci setelah payroll tahun tersebut diposting; profil tahun baru terpisah. Penghasilan pemberi kerja lain tidak dikonsolidasikan. Mode manual tidak menjadi sumber rekonsiliasi otomatis.
- PPh final UMKM: PP 20/2026 (berlaku 22 April 2026) mempertahankan tarif 0,5% dan batas Rp4,8 miliar; omzet usaha kumulatif hingga Rp500 juta bebas PPh final hanya untuk wajib pajak orang pribadi yang layak, bukan jatah per toko. Untuk menguji batas Rp4,8 miliar, PP 20/2026 memakai total peredaran bruto tahun pajak sebelumnya dari usaha dan jasa pekerjaan bebas (final/nonfinal, termasuk luar negeri), sebelum potongan; dalam kondisi tertentu juga digabung omzet pasangan/anak belum dewasa dan Perseroan Perorangan yang didirikan WP/pasangan. Ini uji kelayakan, bukan penghitungan pajak gabungan. Database memuat aturan historis PP 55/2022, transisi 2026 bagi kategori yang ditentukan, dan PP 20/2026 dengan tanggal efektif. Aplikasi hanya menghitung skenario orang pribadi; pengguna memasukkan agregat tahun sebelumnya dan omzet bulanan usaha yang memenuhi syarat secara manual. Aplikasi tidak mengumpulkan/menilai sumber omzet, jenis usaha, pengecualian, atau status hukum secara otomatis. Posting bulanan berurutan sejak Januari (termasuk bulan nol); bagian omzet usaha di atas Rp500 juta kumulatif setahun dikenai PPh jika layak. Pengujian Rp4,8 miliar memberi peringatan tahun berikutnya, tidak langsung menghentikan fasilitas pada bulan ambang terlewati. Jurnal akrual lokal tidak membuat jurnal penjualan; pembayaran dan pelaporan DJP belum terintegrasi.
- Ini alat pembukuan lokal, **bukan penetapan kelayakan DJP atau layanan pajak**. Calculator UMKM belum mengotomatisasi agregasi omzet keluarga/usaha dan jenis wajib pajak selain orang pribadi; verifikasi aturan dan kelayakan aktual sebelum menggunakan angka.

## Koneksi antar-modul

- Invoice, Piutang, Tagihan, dan Utang memakai satu subledger Go SQLite. Invoice membuat jurnal debit akun pengendali piutang `1201` / kredit akun pendapatan yang dipilih; tagihan membuat debit akun beban yang dipilih / kredit akun pengendali utang `2101`. Pembayaran parsial menurunkan item yang sama dan membuat jurnal kas/bank.
- Dashboard, Buku Besar, Neraca, Laba Rugi, Statistik, ekspor jurnal, dan pengingat jatuh tempo membaca jurnal/subledger yang sama. Nilai piutang/utang tidak ditambahkan lagi ke laporan sebagai catatan terpisah.
- Posting Stok/HPP, Aset/Penyusutan, Kas Kecil, Payroll, Pajak, dan Penyesuaian sudah menulis ke jurnal SQLite; Anggaran mengambil realisasi dari akun/jurnal yang sama.
- Saldo awal tahun fiskal sekarang disimpan sebagai rancangan SQLite, hanya menerima akun Neraca, lalu dipratinjau dan diposting satu kali sebagai jurnal pada tanggal mulai tahun fiskal. Posting terlihat di Buku Besar/Neraca; pergantian tahun otomatis belum dilakukan.
- Catatan browser lama tetap tersedia sebagai arsip baca-saja. Tidak diimpor otomatis karena data lama tidak menyimpan akun pengakuan dan tanggal transaksi yang cukup untuk membuat jurnal yang benar. Gunakan backup browser untuk arsip lama dan `.apbak` untuk data pembukuan SQLite.
- Dev web memakai URL same-origin `/api/invoke`; Vite mem-proxy ke Go `127.0.0.1:8080`. Browser tidak menghubungi localhost secara langsung.

## Cadangan data

Backup SQLite terenkripsi dan ekspor portabel `.apbak` mencakup tabel detail akuntansi hingga schema v15, termasuk Sampah, tanggal kedaluwarsa, relasi jurnal, dan pengaturan masa simpan. Format snapshot terbaru v26 menerima v25/v24/v23 serta backup lama v0.20; snapshot lama tanpa data Sampah memulai masa simpan default 30 hari dan tidak dapat memulihkan catatan yang memang tidak ada di dalamnya. Backup JSON browser **berbeda** dan tidak menyimpan pembukuan SQLite. Cadangkan keduanya jika memakai catatan browser-local.

## Keamanan lokal dan biometrik

- PIN opsional 6–12 digit disimpan sebagai hash Argon2id dengan pembatasan percobaan; tanpa PIN, aplikasi terbuka langsung. Kode pemulihan PIN berbeda dari kode pemulihan ekspor `.apbak`; pemulihan PIN menerbitkan kode baru dan menonaktifkan setelan biometrik.
- Di Android, file database Go dienkripsi AES-GCM; kunci data acak dibungkus Android Keystore. PIN maupun biometrik **bukan** kunci database, dan proses aplikasi tetap memegang kunci saat berjalan.
- Biometrik Android memakai `BIOMETRIC_STRONG` melalui `BiometricPrompt` dengan operasi cipher per-pemakaian yang terikat kunci Android Keystore. Perubahan enrolment yang membatalkan kunci memerlukan fallback PIN. Biometrik hanya membuka gate aplikasi; belum ada konfirmasi biometrik untuk aksi sensitif, proteksi backup, atau kunci database.
- `FLAG_SECURE` aktif secara default: mencegah screenshot, screen recording, dan pratinjau recent-app saat activity Android terlihat. Pengguna dapat mematikannya di Keamanan → Blokir screenshot (pilihan disimpan di SharedPreferences `accupro_security`), misalnya untuk mengambil screenshot laporan. Pengujian Android/biometrik masih belum dilakukan pada perangkat.

## Modul Toko/Kasir (dalam pengembangan)

Modul kasir offline untuk satu perangkat sedang dikerjakan di branch `feature/kasir`. Status lengkap ada di `docs/RELEASE_STATUS_KASIR.md`, dan skema tabelnya ada di `docs/kasir-schema.md`.

- Sudah ada: produk dan stok masuk, penjualan dengan jurnal dan idempotensi, riwayat, serta pembatalan. Layarnya ada di menu Toko / Kasir.
- Belum ada: struk dan cetak, retur, shift, pelanggan, piutang, PPN aktif, metode kredit, harga grosir, promo, dan backup v27.
- Di luar cakupan rilis ini: sinkronisasi, server/client, multi-perangkat, multi-toko, peran pengguna, poin member, timbangan, foto produk, EDC, QRIS dinamis, PPOB, F&B, dan impor Excel.

## Pengembangan dan CI

- `npm ci && npm run lint && npm test && npm run build` (Node >=22.22).
- Go: `cd backend-go && GOMEMLIMIT=256MiB go test -p 2 ./...` (Go 1.25.x). Setiap perintah Go wajib diawali `GOMEMLIMIT=256MiB`; build/test batasi `-p 2`.
- AAR Android dibangun dengan `gomobile bind` tanpa kunci lisensi. Sistem lisensi dan langganan sudah dihapus di 1.1.5; semua fitur gratis.
- Untuk backend dev lihat `backend-go/cmd/dev_server`; `npm run dev` hanya UI di Termux. Bridge memakai `/api/invoke` same-origin dan Vite mem-proxy ke Go di `127.0.0.1:8080`; jalankan backend di terminal terpisah. Jika port Vite sudah terpakai, hentikan proses lama atau pilih port lain.
- Push `main` atau tag `v*` memicu `.github/workflows/build.yml`: lint/test/build frontend, build Go AAR, Gradle build, tanda tangan APK, build installer Windows (`.exe`) dan Linux (`.AppImage`, `.deb`), serta zip dan 7z kode sumber. Semua file lalu masuk ke satu draft Release **hanya setelah sukses**. Draft dibuat otomatis saat tag `v*` didorong, atau manual lewat tab Actions → Run workflow pada branch `main`. CI memerlukan secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`; private seed/keystore tidak ikut ZIP. Tidak ada Gradle build lokal pada checkpoint ini.

Status rilis, batasan upgrade, dan hasil validasi: [docs/RELEASE_STATUS_1.0.0.md](docs/RELEASE_STATUS_1.0.0.md).
