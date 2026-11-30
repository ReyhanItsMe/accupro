# AccuPro 0.18.0 — pembukuan offline dengan lisensi bulanan

React 19 + Vite + Tauri 2 + Rust + SQLite. COA, jurnal debit/kredit `i64`, buku besar, laporan, setelan, dan backup/restore database lokal dipertahankan. Lisensi Ed25519 **tanpa server dan tanpa akun online**; daftar harga ditampilkan sebagai katalog frontend offline, sedangkan pembayaran dan penerbitan token tetap manual oleh admin. UI gate dan **semua command Tauri / endpoint HTTP akuntansi** memeriksa lisensi aktif. File SQLite lokal **tidak dienkripsi** dan pengguna dengan akses sistem berkas/kemampuan memodifikasi binary tidak dibatasi oleh gate ini; lindungi perangkat dan backup. Kedaluwarsa tidak menghapus data.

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

Native Tauri desktop/Android: `cargo ... --features native` / `npx tauri android build --apk --target aarch64 --features native`. Cargo default sengaja portabel (`default = []`) untuk Termux; workflow Android mengaktifkan `native` eksplisit. `npm run android:prepare` menjaga ruang status bar/navigasi dan ikon AccuPro. APK fisik belum diuji dalam lingkungan ini. Pada Linux tanpa GTK/WebKit, `cargo check --features native` mungkin tidak tersedia; verifikasi portable core tidak berarti APK sudah berhasil dibuat.

## Migrasi dan backup

**APK dari GitHub Actions:** workflow `.github/workflows/build-android.yml` tetap membangun, menandatangani, dan mengunggah APK versi pengembangan sebagai **Actions → Build Android APK → Artifacts → `AccuPro-0.19.0-dev.3-signed`** setelah job sukses. Gunakan Variable/Secret `ACCU_PUBLIC_KEY_HEX` (kunci publik) serta Secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` untuk signing. Source ZIP ini bukan APK dan lingkungan lokal belum menghasilkan APK. Versi `-dev` tidak dibuatkan GitHub Release agar tidak dikira rilis keamanan final.

**Status 0.19.0-dev.3 (pratinjau pengembangan, bukan rilis keamanan):** Setelah lisensi offline aktif, aplikasi langsung terbuka bila keamanan belum diaktifkan. PIN 6–12 digit dapat diaktifkan atau dinonaktifkan melalui Setelan > Keamanan perangkat; setelah diaktifkan backend menolak command akuntansi/backup sebelum unlock PIN; percobaan PIN dibatasi, kode pemulihan acak 144-bit ditampilkan satu kali untuk reset PIN. Plugin biometrik Tauri dipasang pada Android dan verifikasi diproses di Rust, dengan fallback PIN; toggle biometrik butuh PIN. Restore SQLite menuntut PIN ulang hanya jika keamanan PIN telah diaktifkan; reset/restore JSON browser memiliki konfirmasi PIN pada UI hanya dalam kondisi yang sama, tetapi data browser masih tersimpan plaintext. File database hidup, WAL, snapshot, backup SQLite dan JSON **tetap plaintext**; belum ada SQLCipher/kunci Keystore atau ekspor/impor portabel terenkripsi. PIN tidak mengamankan salinan file. Jangan unggah APK/arsip ini sebagai patch v0.19 final, jangan pindahkan data sensitif sebelum enkripsi dan pengujian perangkat diselesaikan. Tidak ada klaim keamanan setelah uninstall/backup lama.

Skema SQLite v4 menambah `security_state` (hash Argon2 PIN dan kode pemulihan) di samping `license_state` dan menghapus cache `local_session` lama. Migrasi v1/v2 mencadangkan snapshot pra-migrasi (`.v1-pre-migration.db` / `.v2-pre-migration.db`) sebelum mengubah skema; akun/jurnal/baris double-entry dipertahankan. Backup manual SQLite dibuat via SQLite backup API (WAL-consistent) di `app_data_dir/backups` privat (Android di bawah `/data/user/0/<package>/`, jangan hardcode jalurnya). Backup lama dari `getExternalFilesDir(null)/custom` disalin dan divalidasi ke folder privat tanpa menghapus berkas asal; salinan asal tetap plaintext. Restore menerima skema v2/v3/v4 dan mempertahankan PIN, status lisensi/watermark lokal sebelum restore supaya tidak bisa mengembalikan token lama. **Backup dan database saat ini BELUM terenkripsi**; folder privat terhapus saat uninstall dan belum ada ekspor/impor portabel. Jangan mengandalkan backup internal sebagai satu-satunya cadangan. Saat expired, database dan file backup tidak dihapus, tetapi command akuntansi/backup terkunci sampai renewal. Backup JSON browser lama **tidak** mencakup data SQLite; simpan kedua jenis cadangan jika masih memakai data browser lama. File SQLite, WAL, snapshot, dependency, hasil build dan kunci operator tidak ikut ZIP sumber.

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
