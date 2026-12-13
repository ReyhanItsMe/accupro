# AccuPro 1.18.4

![Tiga layar AccuPro](public/landing/hero-tiga-layar.webp)

AccuPro adalah aplikasi pembukuan untuk usaha kecil dan menengah. Anda bisa mencatat jurnal, piutang, utang, gaji, pajak, dan kasir. Semua data tersimpan di perangkat Anda.

**Gratis 100%, tanpa iklan, tanpa langganan.** Aplikasi tetap bisa dipakai tanpa internet.

<p align="center">
  <img src="public/landing/phone-kasir.webp" alt="Layar Kasir" width="180">
  <img src="public/landing/phone-statistik.webp" alt="Layar Statistik" width="180">
  <img src="public/landing/phone-kalender.webp" alt="Layar Kalender" width="180">
</p>

## Unduh

Unduh versi terbaru dari [halaman rilis](https://github.com/ReyhanItsMe/accupro/releases/latest).

- **Android 6.0 ke atas:** satu file APK untuk HP 32-bit dan 64-bit. Saat memasang dari luar Play Store, Android akan meminta izin "Pasang aplikasi tidak dikenal" untuk browser atau aplikasi file yang Anda pakai.
- **Windows dan Linux:** installer `.exe` untuk Windows, serta `.AppImage` dan `.deb` untuk Linux.

Bahasa yang tersedia saat ini hanya Bahasa Indonesia.

## Fitur

- **Pembukuan:** jurnal dan catat transaksi dengan cepat, buku besar, daftar akun yang bisa diubah, tutup buku per periode, dan saldo awal tahun pembukuan.
- **Laporan:** neraca saldo, laba rugi, neraca, arus kas, perubahan modal, anggaran, grafik keuangan, dan simpan data ke file.
- **Piutang, utang, dan kas:** invoice (faktur), tagihan, pembayaran sebagian, kas dan bank, kas kecil, dan pencocokan saldo bank.
- **Gaji, pajak, dan aset:** gaji karyawan tetap dengan PPh 21, PPh final untuk UMKM, serta aset tetap dan penurunan nilainya. Fitur ini adalah alat bantu hitung, bukan layanan resmi Direktorat Jenderal Pajak.
- **Kasir dan toko:** keranjang belanja, diskon, struk, produk, stok, pelanggan, dan laci kas. Menu Toko bisa dinyalakan di Pengaturan Usaha. Fitur ini masih berkembang.
- **Alat bantu:** kalkulator PPN dan diskon, pembagian keuntungan, ubah satuan, kurs mata uang asing, kalender jatuh tempo, dan pindai struk.
- **Data dan keamanan:** cadangan manual dan otomatis, file cadangan `.apbak` yang terenkripsi, tempat sampah untuk mengembalikan catatan yang terhapus, PIN atau sidik jari (opsional), dan kunci otomatis saat dibiarkan.

## Privasi

- Data pembukuan disimpan di perangkat Anda. AccuPro tidak punya server yang menyimpan data pembukuan Anda.
- Aplikasi hanya terhubung ke internet untuk melihat kurs dan mengecek pembaruan.
- Kami tidak menjual data dan tidak memakainya untuk iklan.

## Cadangan

- **Cadangan otomatis:** dibuat sesuai jadwal 1, 7, 14, atau 30 hari (default 7 hari). AccuPro menyimpan 5 cadangan otomatis terbaru. Cadangan dibuat saat aplikasi dibuka, dan hanya di Android.
- **Cadangan manual:** tidak pernah dihapus otomatis.
- **File `.apbak`:** terenkripsi dengan kode pemulihan. Simpan kode itu di tempat aman. Tanpa kode, file cadangan tidak bisa dibuka.

Sebelum menghapus aplikasi atau berganti perangkat, buat cadangan `.apbak` terlebih dahulu.

## Keamanan

- **PIN:** opsional, 6 sampai 12 digit. PIN disimpan sebagai hash Argon2id dengan batas percobaan.
- **Enkripsi di Android:** file database dienkripsi dengan AES-GCM. Kuncinya dilindungi Android Keystore.
- **Sidik jari atau wajah:** hanya dipakai untuk membuka aplikasi. Biometrik belum dipakai untuk konfirmasi aksi sensitif atau untuk membuka database.
- **Blokir screenshot:** `FLAG_SECURE` aktif secara default. Untuk mengambil screenshot laporan, matikan lewat Keamanan, lalu pilih Blokir screenshot.

## Status dan batasan

- Beberapa hal belum diuji di HP fisik: izin saat pemasangan, tata letak di layar kecil, pembatasan screenshot, dan cadangan otomatis.
- Versi Windows dan Linux belum diuji di luar CI.
- Hasil perhitungan pajak perlu diperiksa dengan konsultan pajak atau akuntan sebelum dipakai.
- Perubahan setiap versi tercatat di [CHANGELOG.md](CHANGELOG.md).

## Bangun dari source

Yang dibutuhkan: Node.js 22.22 atau lebih baru, dan Go 1.25.

```bash
npm ci
npm run lint
npm test
npm run build
```

- **Situs publik (landing):** `npm run dev:web` lalu buka `http://localhost:8000`.
- **Backend Go:** `cd backend-go && GOMEMLIMIT=256MiB go test -p 2 ./...`. Di mesin dengan RAM kecil, batasi memori dan jumlah proses seperti ini.
- **Aplikasi desktop:** jalankan `npm run desktop:backend` (butuh Go), lalu `npm run desktop:start`. Untuk installer, jalankan `npm run desktop:dist`.

Struktur singkat:

- `src/`: tampilan aplikasi (React)
- `src/landing/`: situs publik (beranda, privasi, dan ketentuan)
- `backend-go/`: backend offline dengan SQLite
- `android/`: proyek Android (Capacitor)
- `desktop/`: aplikasi desktop (Electron)
- `tests/`: tes otomatis

## Rilis otomatis

Push ke `main` atau tag `v*` menjalankan `.github/workflows/build.yml`. Workflow ini menjalankan lint, tes, dan build, lalu membuat APK, installer Windows, AppImage dan `.deb` untuk Linux, serta arsip kode sumber. Semua file masuk ke satu draft rilis hanya jika build berhasil.

## Masalah dan saran

Laporkan bug atau minta fitur lewat [GitHub Issues](https://github.com/ReyhanItsMe/accupro/issues/new).

## Lisensi

AccuPro dirilis dengan lisensi MIT. Lihat [LICENSE](LICENSE). Hak cipta © 2026 Prixma Studio.
