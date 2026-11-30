# AccuPro — Frontend

Aplikasi akuntansi **double-entry, offline-first** untuk Android & desktop.
Frontend: **Vite 8 · React 19 · Tailwind CSS v4 · React Router v8**. Kerangka native **Tauri 2 + Rust** tersedia mulai v0.13; antarmuka WebView memakai kontrol kustom. Backend jurnal native/SQLite, Supabase/Google OAuth nyata belum terhubung.

## Teknologi

| Paket | Peran |
| --- | --- |
| Vite 8 + `@vitejs/plugin-react` | Dev server & build tool |
| React 19 / React DOM | UI library |
| React Router 8 | Routing sisi klien (import dari `react-router`) |
| Tailwind CSS 4 (`@tailwindcss/vite`) | Styling utility-first |
| `@tauri-apps/cli`, `@tauri-apps/api`, plugin deep-link/opener | CLI native + jembatan Rust; deep link dan opener terdaftar (OAuth belum aktif) |
| `@supabase/supabase-js` | Autentikasi (Google, Email, OTP No. HP) |
| `react-icons` | Ikon (Feather; dompet dari Material) |
| `motion` | Animasi (count-up, stagger, drag-to-reorder via `Reorder`) |
| `recharts` | Chart Dashboard & Statistik (batang & donat) — di-load terpisah (lazy) |
| ESLint 10 | Linting (`react-hooks`, `react-refresh`) |

## Prasyarat

- Node.js **≥ 22.22** (disarankan **Node 24 LTS** — lihat `.nvmrc`)
- npm ≥ 10
- Untuk build Android lokal: Rust stable **≥ 1.94**, Java 21, Android SDK (platform 36, build-tools 36.0.0, platform-tools) dan NDK 27.2.12479018; set `ANDROID_HOME`, `NDK_HOME`, dan pasang target `aarch64-linux-android`. Ini **belum terpasang di sandbox ini**; workflow GitHub memasangnya pada runner.

## Menjalankan project

```bash
nvm use            # opsional — ikuti versi Node di .nvmrc (24)
cp .env.example .env   # isi VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY (opsional untuk tes UI)
npm install        # install dependensi (membuat folder node_modules/)
npm run dev        # dev server → http://localhost:1420  (port tetap, sesuai kebutuhan Tauri)
npm run lint       # cek kualitas kode
npm test           # unit test layanan backup, format, kurs, statistik & navigasi
npm run build      # build produksi ke folder dist/
npm run preview    # pratinjau hasil build
```

> `node_modules/`, `dist/`, `src-tauri/target/`, `src-tauri/gen/`, dan `.env` **tidak disimpan** di repo/ZIP (lihat `.gitignore`). Di workspace pengembangan ini `node_modules` adalah symlink ke dependency di luar `/home/user/accupro` (di `/tmp/`); setelah clone biasa jalankan `npm ci`.

## Struktur folder

```
src/
├── assets/                     # Font, logo, banner, dan hero tersimpan lokal
├── config/                     # Rute nav & 18 aksi cepat
├── components/
│   ├── atoms/                  # Button, Input, CurrencyInput, Badge, Skeleton
│   │   ├── Select.jsx          # Dropdown bermerek: bottom sheet + pencarian + grup opsi
│   │   ├── DateField.jsx       # Kalender kustom: pilih tanggal, bulan, tahun
│   │   ├── Overlay.jsx         # Modal/bottom sheet: fokus, Escape, kunci scroll
│   │   ├── ConfirmDialog.jsx   # Konfirmasi hapus/pulihkan (tanpa window.confirm)
│   │   ├── FilePicker.jsx      # Tombol unggah kustom (OS membuka picker/kamera)
│   │   └── Switch.jsx          # Toggle PPN kustom
│   ├── molecules/              # PageHeader (wallpaper), InsightCard, SettingsHeader, BackLink,
│   │                           # StatCard, JournalRowItem, EmptyState, Toast
│   ├── organisms/              # Sidebar, FloatingBar, QuickActions, chart, JournalForm, tabel
│   └── layout/                 # AppShell + ProtectedRoute
├── hooks/                      # useAuth, useAsyncData, useNetworkStatus, useToast, useSettings
├── pages/
│   ├── auth/                   # Login demo
│   ├── dashboard/              # Saldo, menu cepat, ringkasan, transaksi
│   ├── statistics/             # Statistik agregat jurnal + catatan admin
│   ├── help/                   # FAQ offline (cari/filter) + susun laporan bug
│   ├── journal/                # Daftar, buat jurnal, Buku Besar
│   ├── reports/                # Ringkasan + Neraca, Laba Rugi, Arus Kas
│   ├── calculator/             # Biasa, PPN, Diskon & Margin
│   ├── tools/                  # Kalender, Invoice/Tagihan/Piutang/Hutang, Transfer,
│   │                           # Scan, Kategori, Ekspor, Notifikasi, Konversi USD↔IDR
│   └── settings/               # Hub Setelan, usaha, format, tahun buku, keamanan,
│                               # backup lokal/cloud (rencana), reset data
├── services/                   # tauriBridge, journalService, mockData, settingsService,
│                               # backupService, rateService, statisticsService
├── utils/                      # Formatters, validator, reporting
├── App.jsx                     # React Router v8
├── index.css                   # Tailwind, font lokal, reset WebView, reduced-motion
└── main.jsx                    # Entry point
src-tauri/                       # Rust shell, konfigurasi, capabilities & ikon AccuPro
scripts/prepare-android.mjs      # Patch generated MainActivity + salin ikon launcher
.github/workflows/build-android.yml # CI debug APK Android ARM64
```

## Rute

Semua halaman di bawah memerlukan sesi lokal demo, kecuali `/login`. Data contoh berasal dari `mockData.js` (27 jurnal Jun–Nov 2026); jurnal baru dan catatan administratif tersimpan dalam `localStorage` browser/WebView.

| Path | Halaman |
| --- | --- |
| `/login`, `/` | Masuk demo; Dashboard |
| `/journal`, `/journal/new`, `/journal/ledger` | Daftar jurnal, buat jurnal double-entry, Buku Besar per akun |
| `/reports`, `/reports/balance-sheet`, `/reports/income-statement`, `/reports/cash-flow` | Ringkasan laporan; Neraca kumulatif; Laba Rugi & Arus Kas dengan filter bulan |
| `/statistics` | Tab Statistik: saldo, pendapatan/beban, arus kas, neraca, jurnal, chart & status administrasi |
| `/calculator`, `/calculator/ppn`, `/calculator/discount` | Kalkulator biasa, PPN (tarif dapat diubah), diskon & margin |
| `/calendar` | Kalender jurnal per tanggal |
| `/invoice`, `/bills`, `/receivable`, `/payable` | Catatan administratif CRUD: invoice, tagihan, piutang, hutang (lokal browser; **tidak** otomatis masuk jurnal) |
| `/transfer` | Pindah Kas ↔ Bank dengan jurnal double-entry |
| `/scan` | Pratinjau foto struk di perangkat, input jurnal manual (OCR/lampiran **belum** tersedia) |
| `/categories` | Cari kategori/daftar akun bawaan (belum bisa tambah akun kustom) |
| `/export` | Unduh CSV jurnal & akun |
| `/storage` | Backup & Restore JSON di Setelan/sidebar, **bukan** tab Data pada floating bar |
| `/settings`, `/settings/business`, `/settings/format`, `/settings/fiscal` | Hub Setelan, profil usaha & kasir, format angka/mata uang, tahun buku & rancangan saldo awal per tahun |
| `/settings/cloud`, `/settings/security`, `/settings/data` | Rencana cloud Drive, status keamanan (native menunggu), reset/hapus data lokal |
| `/notifications`, `/tools/currency` | Ringkasan jatuh tempo; konversi USD↔IDR online/cache/manual |
| `/help`, `/help/bug` | FAQ offline yang dapat dicari; susun, salin/unduh laporan bug & tautan ke issue proyek |

**Batasan:** `src-tauri/` baru kerangka native, belum ada SQLite/perintah keuangan Rust atau Supabase Auth. Sesi login Google/Email/OTP adalah simulasi; tidak ada akses Drive. Backup manual menyimpan JSON di folder pilihan jika dialog sistem `showSaveFilePicker` tersedia, selain itu unduhan browser. Auto-backup folder & jadwal background, backup cloud, biometrik/PIN, taut akun, hapus akun server belum aktif; UI menyatakannya eksplisit. Backup JSON mencakup data lokal aplikasi tetapi **tidak** mencakup sesi/token/PIN/foto struk yang belum tersimpan. Data contoh bawaan kode tidak dapat dihapus. Jangan masukkan data sensitif/nyata saat mode demo.

## Konvensi

- **Tauri hanya diakses lewat `services/tauriBridge.js`** (`callCommand`, `listenDeepLink`, `isTauri`) — UI tidak pernah memanggil Rust langsung; data lewat `services/*Service.js`.
- **Loading state**: halaman memakai `useAsyncData(service.fn)` → tampilkan `Skeleton` saat `isLoading`, `EmptyState` saat kosong / `error`.
- **Micro-animations**: token `animate-fade-up` (transisi halaman), `animate-fade-in` (label nav), `animate-shimmer` (skeleton), `animate-ring` (lonceng) didefinisikan di `index.css` `@theme`; efek tekan memakai `active:scale-*`. Semua otomatis dimatikan bila pengguna memilih *reduce motion*.
- Import router selalu dari `'react-router'` (`react-router-dom` sudah dihapus di v8; `react-router/dom` hanya untuk RSC).
- Halaman baru → file di `src/pages/<fitur>/`, daftarkan `<Route>` di `src/App.jsx`, tambahkan item di `config/navItems.js` bila perlu.
- Komponen mengikuti **atomic design**: `atoms` → `molecules` → `organisms` → `layout`.
- Penamaan file komponen: `PascalCase.jsx`; util/hook/service: `camelCase.js`.

## Status (0.14.0) — Android system bars & ikon

- Berdasar **repo terbaru `ReyhanItsMe/accupro` commit `4f90db9`** (30 November 2026). Perubahan upstream seperti identifier Android `com.prixmastudio.accupro`, penambahan `serde`/`serde_json`, dan workflow signed release dipertahankan.
- Android Tauri: jalankan `npm run android:prepare` **sesudah** `tauri android init`, **sebelum** `tauri android build` (workflow melakukannya otomatis). Script mengubah `MainActivity.kt` yang dibuat oleh Tauri secara idempoten: root WebView diberi inset sistem & cutout native, jam/baterai tidak bertabrakan dengan header, serta tombol sistem Back/Home/Recents tetap milik Android dengan strip navigasi abu-abu di bawah floating bar. Icon launcher dari logo AccuPro disalin ke generated resources. `src-tauri/gen/` tetap tidak diikutkan repo/ZIP.
- Browser/iOS menggunakan `viewport-fit=cover` dan CSS `env(safe-area-inset-*)` untuk header, floating bar, sidebar, dialog, toast, login, dan 404. Pada Android Tauri CSS tidak menambahkan inset kedua kali karena sudah ditangani native. Floating bar tetap navigasi utama (`Beranda · Jurnal · Laporan · Statistik`); komponen lama `BottomNav` yang masih menyebut Data telah dibuang.
- Ikon Tauri, Android, desktop, iOS, serta favicon dihasilkan ulang dari gambar AccuPro yang diberikan pengguna. Sumber asli ada di `src/assets/logo/accupro-logo-full.png`; jangan gunakan ikon bawaan Tauri. Versi `package.json`, lockfile, Cargo dan konfigurasi Tauri: **0.14.0**.
- Workflow upstream `.github/workflows/build-android.yml` tetap membangun **release APK ARM64 bertanda tangan** dan draft GitHub Release. Butuh tiga GitHub Secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Platform SDK diperbarui ke 36, Java 21, Node 24, dan tes/lint dijalankan sebelum build. Build Android **belum diverifikasi di sandbox ini** karena Rust/SDK Android tidak terpasang; perlu menjalankan workflow dan mengecek APK pada perangkat nyata.

Untuk build Android lokal (setelah Rust/Java/SDK/NDK siap):

```bash
npm ci
npm run tauri -- android init --ci
npm run android:prepare
npm run tauri -- android build --apk --target aarch64
```

`npm run build` tetap hanya membangun frontend. `node_modules/`, `dist/`, `src-tauri/target/`, `src-tauri/gen/`, `.gradle/` serta keystore tidak masuk ZIP. **Jangan commit berkas keystore.**

### Rujukan Tauri

- [Setup Tauri pada proyek yang sudah ada](https://v2.tauri.app/start/create-project/#manual-setup-tauri-cli)
- [Prasyarat Android](https://v2.tauri.app/start/prerequisites/#android)
- [Build APK Android](https://v2.tauri.app/distribute/google-play/#build-apks)
- [Signing Android untuk distribusi](https://v2.tauri.app/distribute/sign/android/)

## Riwayat

- **0.14.0** — Sinkron dengan upstream `4f90db9`; native system-bar insets dan warna navigasi Android, CSS safe-area browser/iOS, ikon dari gambar pengguna, CI patch setelah init, perbaikan tes repo terbaru.
- **0.13.0** — Instal Tauri CLI 2.13, scaffold Rust/mobile, identitas & ikon AccuPro, plugin dan capability, fallback jurnal aman di WebView, workflow debug APK ARM64; artefak generated dikecualikan.
- **0.12.0** — Tab Data → Statistik agregat (`/statistics`) dengan filter periode, chart, KPI, administrasi terpisah; semua tombol kembali dipindah ke baris di atas hero dengan label tujuan yang jelas.
- **0.11.0** — Visual lintas halaman dengan wallpaper baru (PNG asli + WebP optim), hero/kartu insight/chart/SVG tren, scrollbar kustom, Login/404 baru, FAQ offline dan formulir laporan bug lokal yang tidak mengklaim terkirim.
- **0.10.0** — Setelan: backup manual V2 + restore V1/V2, estimasi penyimpanan, pilihan jadwal auto (belum berjalan), cloud/security (status integrasi), profil usaha/kasir, format IDR, rancangan saldo awal tahunan, reset/hapus lokal; konversi USD↔IDR online/cache/manual.
- **0.9.0** — Kontrol UI khusus WebView: Select sheet berpencarian, kalender tanggal/bulan/tahun, angka tanpa spinner, Switch, FilePicker visual, konfirmasi kustom, reset gaya input; semua pemanggil diperbarui. Tanpa integrasi native Capacitor.
- **0.8.0** — Seluruh halaman frontend tersambung: jurnal baru, Buku Besar, tiga laporan dengan filter, tiga kalkulator, kalender, administrasi lokal, transfer, kategori, scan pratinjau, ekspor CSV, backup JSON browser, setelan, notifikasi jatuh tempo. Route lazy-load + skeleton, lint/build teruji.
- **0.7.2** — Sidebar: sub-kategori (accordion) diganti label seksi (Menu · Jurnal · Laporan · Kalkulator); nama item dipotong satu baris dengan elipsis.
- **0.7.1** — Perbaikan Sidebar: highlight aktif hanya untuk rute yang benar-benar aktif (sub-item pencocokan persis; grup yang sekadar terbuka tidak berwarna aktif).
- **0.7.0** — Menu cepat: 18 ikon utama + 2 opsi fixed (maks. 20); chart tanpa kotak & tanpa outline fokus (`accessibilityLayer=false`); Sidebar: sub-navigasi accordion (Jurnal, Laporan, Kalkulator, Kalender, Data); toast global `useToast`.
- **0.6.0** — Dashboard: hero berbackground + kartu Saldo Kas (count-up, arus kas, dompet), QuickActions (2 baris geser, Semua/Atur, drag reorder tersimpan di localStorage), chart recharts (batang 6 bulan, donat beban), toast, `utils/reporting.js`, mock data Jun–Nov 2026; paket `motion` + `recharts`.
- **0.5.0** — Sidebar: banner, opsi akun (avatar + nama + status), tombol setelan (→ `/settings`, halaman placeholder), tombol ☰ pindah ke header.
- **0.4.0** — Navigasi: TopHeader (logo + notifikasi), FloatingBar full-width (4 ikon + tombol + + tombol sidebar), Sidebar, `config/navItems.js`, aset logo; micro-animations (fade-up/fade-in/shimmer/ring, stagger sidebar, `prefers-reduced-motion`); loading skeleton (`Skeleton`, `useAsyncData`, `journalService`).
- **0.3.0** — Restrukturisasi: Tailwind v4, Tauri 2 + Supabase deps, atomic design, font lokal, `.env.example`.
- **0.2.0** — React Router 7 → 8, minimum Node ≥ 22.22, tambah `.nvmrc` & `engines`.
- **0.1.0** — Inisialisasi starter: Vite 8 + React 19 + React Router + ESLint.

## Lisensi

MIT — lihat [LICENSE](./LICENSE). Font Inter: SIL OFL 1.1 (lihat `src/assets/fonts/Inter-OFL-LICENSE.txt`).
