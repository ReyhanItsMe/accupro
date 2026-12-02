# AccuPro v0.22.0-dev.1 — pratinjau Capacitor + Go (BELUM RILIS)

**Perhatian:** v0.22 menggunakan applicationId APK lama `com.prixmastudio.accupro`, bukan pembaca database SQLCipher lama. **Ekspor backup portabel `.apbak` dan simpan kode pemulihannya sebelum memasang APK update**; jangan hapus APK/data lama. Baca [MIGRATION_REPORT.md](MIGRATION_REPORT.md) untuk risiko, gerbang migrasi, splash/ikon, CI otomatis dan batasan uji. Dokumentasi v0.20 Rust/Tauri di bawah ini adalah arsip, bukan instruksi membangun APK baru.

## Arsip v0.20.0-dev.1

# AccuPro v0.20.0-dev.1 — pratinjau enkripsi dan perbaikan biometrik

React 19 + Vite + Tauri 2 + Rust + SQLite. COA, jurnal debit/kredit `i64`, buku besar, laporan, setelan, dan backup/restore database lokal dipertahankan. Lisensi Ed25519 **tanpa server dan tanpa akun online**; daftar harga ditampilkan sebagai katalog frontend offline, sedangkan pembayaran dan penerbitan token tetap manual oleh admin. UI gate dan **semua command Tauri / endpoint HTTP akuntansi** memeriksa lisensi aktif. Pada jalur native v0.20, SQLite baru ditulis menggunakan SQLCipher dan kunci acak yang dibungkus Android Keystore; backup baru dienkripsi. Salinan dari versi lama dapat tetap plaintext dan modder dengan akses ke proses yang berjalan tetap dapat membaca data; baca bagian peringatan di bawah. Kedaluwarsa tidak menghapus data.

## Pengaturan operator — lakukan sendiri di Termux

1. Di direktori `src-tauri`, jalankan `cargo run --no-default-features --bin keygen`. Perintah membuat `.license_private.key` berisi seed 64 hex (izin 0600 pada Unix) dan menampilkan `ACCU_PUBLIC_KEY_HEX`. **JANGAN** bagikan/commit seed. File tersebut tidak disediakan dalam ZIP sumber.
2. Simpan public key dari langkah 1 untuk kompilasi Rust. Contoh: `export ACCU_PUBLIC_KEY_HEX=<64-hex-public-key>`. Untuk workflow GitHub Actions, atur repository **variable atau secret** `ACCU_PUBLIC_KEY_HEX`. Workflow menolak build jika nilainya tidak berformat 64 hex. Build tanpa public key tetap dapat dikompilasi untuk development tetapi **tidak dapat mengaktifkan lisensi** (fail closed). Public key harus sama pada APK dan dev-server yang memverifikasi token.
3. Atur `VITE_ADMIN_WHATSAPP=628xxxxxxxxxx` di `.env` atau environment build Vite (repository **variable** `VITE_ADMIN_WHATSAPP` untuk GitHub Actions) jika ingin tombol kontak admin. Nomor tidak hardcoded. Harga katalog frontend mengikuti pilihan pengguna untuk tampil offline; perubahan harga memerlukan build APK baru. Pembayaran tidak diproses aplikasi.
4. Setelah pelanggan memberikan Device ID, dari direktori `src-tauri` jalankan `cargo run --no-default-features --bin mint_license -- --device AP-XXXXXXXX --days 30`. Opsi `--extend-from UNIX_TS` bila perlu. Mint menumpuk durasi otomatis di atas kedaluwarsa terakhir pada `issued_licenses.csv` untuk device itu dan mencetak expiry UTC/WIB. Kirim **hanya token**, bukan file seed atau CSV. Simpan CSV+seed dengan aman dan buat backup operator sendiri; jangan kirim di source ZIP. Untuk menghindari duplikasi/issuance bersamaan, jalankan CLI oleh satu operator pada satu mesin.
5. Pengguna menempel token pada PaidGate atau Setelan → Perpanjang lisensi. Token format `base64url_nopad(JSON compact).base64url_nopad(Ed25519 signature)` dan memuat `license_id,device_id,plan,issued_at,expires_at`. Aktivasi menolak signature rusak, device lain, masa berlaku habis, issued_at tidak lebih baru, dan rollback jam > 300 detik. Status: `UNACTIVATED`, `INVALID`, `CLOCK_TAMPERED`, `EXPIRED`, `ACTIVE`; peringatan sejak H-5.

## Daftar harga publik (offline)

Rute `/pricelist` terbuka sebelum maupun sesudah aktivasi. Katalog di `src/config/pricing.js` (frontend, bukan Rust) memuat 1 bulan Rp 15.000 (30 hari), 2 bulan Rp 25.000 (60 hari), 3 bulan Rp 35.000 (90 hari), 6 bulan Rp 60.000 (180 hari), dan 1 tahun Rp 100.000 (365 hari). Perubahan harga harus diikuti rilis APK baru; pembayaran tetap ditangani admin di luar aplikasi. Tombol pesan menggunakan `VITE_ADMIN_WHATSAPP` bila tersedia. Admin harus menerbitkan token memakai `mint_license --days` sesuai periode paket; verifikasi backend tidak membaca harga atau menentukan jenis paket berbayar.

**Perhatian:** jangan mengganti kunci publik pada update aplikasi tanpa rencana migrasi lisensi lama; token yang ditandatangani kunci sebelumnya tidak akan valid. Menghapus database/aplikasi menghapus watermark anti-replay lokal. Deteksi perubahan jam dan anti-replay ini adalah pertahanan offline berbasis data lokal, bukan proteksi hardware / server.

Jika menerapkan v0.18 melalui patch/upload file ke repository v0.17, **hapus dan commit penghapusan** file auth lama yang masih terlacak Git (`tests/auth.test.mjs`, `src/services/authService.js`, `src/hooks/useAuth.js`, halaman `src/pages/auth/`, file `auth_cmd.rs`/`auth_service.rs`/`models/auth.rs`/`session_repo.rs`, dan `AUTH_SETUP.md`). Workflow sementara membersihkan file tersebut pada checkout CI, tetapi repository tetap perlu dirapikan agar test lokal dan kode sumber konsisten.

## Development

```sh
npm ci
npm run dev                 # Vite untuk browser/Termux: localhost:5173
# terminal lain, dari src-tauri/:
ACCU_PUBLIC_KEY_HEX=<64-hex-public-key> cargo run --no-default-features --features dev-server --bin dev_server
```

Server HTTP hanya bind `127.0.0.1:3030` dan menerima Origin browser `localhost:5173` / `127.0.0.1:5173`; tidak dikemas dalam APK. CORS/origin adalah pembatas development, **bukan autentikasi** bagi proses lokal. Host dev ID tersimpan sebagai `.dev_device_id` di direktori data (`ACCUPRO_DEV_DATA_DIR` bila disetel); di Android ID berasal dari `Settings.Secure.ANDROID_ID` yang di-hash SHA-256 dengan salt `accupro-v1` menjadi `AP-` + delapan hex uppercase. Jika Vite dibuka tanpa Tauri/backend HTTP, gate tetap terkunci. Command tersedia pada kedua transport: `get_device_id`, `get_license_status`, `activate_license`, `clear_license`, diikuti command pembukuan yang hanya tersedia untuk lisensi aktif.

Untuk build CLI Rust langsung di Termux, instal `clang openssl pkg-config` lalu set `OPENSSL_NO_VENDOR=1`, `OPENSSL_LIB_DIR="$PREFIX/lib"`, `OPENSSL_INCLUDE_DIR="$PREFIX/include"`, `CC=clang`, `CFLAGS="--target=aarch64-linux-android24"`, dan `CFLAGS_aarch64_linux_android="--target=aarch64-linux-android24"` di terminal yang sama sebelum menjalankan Cargo. Jalur Termux (`--no-default-features`) memakai file kunci development `.dev_db_key_hex`, bukan Android Keystore; jangan gunakan CLI Termux sebagai pengganti uji APK.

Native Tauri desktop/Android: `cargo ... --features native` / `npx tauri android build --apk --target aarch64 --features native`. Cargo default sengaja portabel (`default = []`) untuk Termux; workflow Android mengaktifkan `native` eksplisit. `npm run android:prepare` menjaga ruang status bar/navigasi dan ikon AccuPro. APK fisik belum diuji dalam lingkungan ini. Pada Linux tanpa GTK/WebKit, `cargo check --features native` mungkin tidak tersedia; verifikasi portable core tidak berarti APK sudah berhasil dibuat.

## Migrasi dan backup

**APK dari GitHub Actions:** workflow `.github/workflows/build-android.yml` tetap membangun, menandatangani, dan mengunggah APK versi pengembangan sebagai **Actions → Build Android APK → Artifacts → `AccuPro-0.20.0-dev.1-signed`** setelah job sukses. Gunakan Variable/Secret `ACCU_PUBLIC_KEY_HEX` (kunci publik) serta Secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` untuk signing. Source ZIP bukan APK; build Android belum dijalankan di lingkungan ini. Versi `-dev` tidak dibuatkan GitHub Release.

**Status v0.20.0-dev.1 (BUKAN rilis final):** PIN tetap opsional dan hanya diaktifkan dari Setelan. Rust sekarang membuka/migrasi database aktif lewat SQLCipher dengan kunci acak 256-bit. Di Android kunci tersebut dibungkus dengan AES-GCM Android Keystore dan disimpan sebagai ciphertext di private SharedPreferences; pada Termux/desktop development kunci berada di file privat `.dev_db_key_hex` (lebih lemah). Backup internal BARU `.apbak` adalah ciphertext AES-256-GCM device-bound, bukan `.db` mentah. Ekspor/impor pembukuan portabel memakai kode acak per ekspor (Argon2 + AES-GCM) dan menjaga lisensi/PIN perangkat tujuan. Ekspor JSON browser BARU `.apjson` dienkripsi WebCrypto AES-GCM dengan kode acak terpisah. Prompt biometrik Android tidak lagi mengunci sesi saat Activity sistem mengambil fokus; keberhasilan verifikasi diperiksa di backend Rust. **Belum diuji dalam APK/HP Android 14–15 milik pengguna.**

**Peringatan migrasi:** Migrasi dari SQLite plaintext v1–v4 membuat kandidat terenkripsi dan memeriksa integritas sebelum mengganti file utama. Crash di tengah pergantian dicoba dipulihkan tanpa membuat database kosong. Namun snapshot pra-migrasi, backup `.db` v0.18 yang sudah ada di folder privat maupun eksternal, dan backup JSON lama **tetap plaintext**; tidak ada klaim secure-erase flash. v0.20 tidak membuat salinan `.db` plaintext baru, tetapi backup lama tidak otomatis dihapus/diimpor ulang (untuk mencegah kehilangan data). Jangan hapus APK/data lama atau uninstall sebelum memastikan ekspor portabel berhasil tersimpan dan dapat dipulihkan.

**Keterbatasan penting:** `localStorage` browser yang aktif masih plaintext (yang dienkripsi adalah file JSON ekspornya). Ekspor/impor portabel Android memakai dialog dokumen SAF melalui plugin `tauri-plugin-android-fs` dan membaca ulang berkas setelah disimpan, tetapi alur pada perangkat **belum diuji**; *jangan mengandalkannya sebagai satu-satunya cadangan* sebelum diuji di dua HP. Backup internal device-bound tidak bisa dipindah ke HP lain dan hilang saat uninstall. Pengujian Android Keystore, update data v0.18, verifikasi biometrik/focus, save/open file Android, dan pemulihan di HP baru **belum dilakukan**. Perbaikan biometrik adalah perbaikan berdasarkan analisis kode, bukan jaminan bahwa bug di HP sudah hilang. Jika aplikasi gagal membuka database, **jangan hapus data**: pulihkan backup yang tersedia setelah penyebab diketahui. Berkas sumber dan hasil build tidak menyertakan kunci operator, DB pribadi, atau kode pemulihan.

## Verifikasi

```sh
cd src-tauri
cargo fmt --all -- --check
cargo test --no-default-features --lib
cargo check --no-default-features --features dev-server --bin dev_server --bin keygen --bin mint_license
cd ..
npm test && npm run lint && npm run build
```

Uji mencakup migrasi/backup, jurnal seimbang, signature/device/replay/expiry/rollback/H-5. Pengujian APK dan Termux fisik harus dilakukan pada perangkat/lingkungan pengguna.
