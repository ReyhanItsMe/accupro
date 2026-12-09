# Status Rilis: Modul Toko/Kasir AccuPro

Dokumen ini diperbarui di setiap milestone. Status di sini hanya mencatat yang sudah dijalankan dan lulus. Apa pun yang belum dijalankan ditandai terang-terangan.

Branch: `feature/kasir`. Basis: `3df134f` (baseline v1.0.0 di atas `4f90db9`; commit `7b068ba` yang disebut brief tidak tersedia secara lokal).

**Ringkasan jujur:** modul kasir **belum selesai**. Backend penjualan sudah mencakup barcode dengan pengali dan harga paket, grosir, promo, metode CREDIT dengan piutang, dan PPN yang nonaktif secara default. Retur, shift, laporan kasir, struk/ESC-POS, backup v27, aplikasi Android, dan tes beban belum dikerjakan. Sebagian besar fitur baru ini baru ada di backend dan belum punya tampilan di `/shop`.

## Progres milestone

| Milestone | Status | Catatan |
|---|---|---|
| M1 Fondasi backend (migrasi v16, cadangan pra-migrasi, ekstraksi biaya persediaan) | Selesai, commit `2d0fb63` | Tes Go lulus. |
| M2 Produk, barcode, kategori, harga grosir, promo, katalog | Selesai (backend dan UI, belum diuji di peramban) | Backend: produk, barcode satuan dan paket (pengali dan harga paket yang habis dibagi isi), kategori (CRUD dan penugasan), grosir maksimal 3 tier, promo persen atau potongan per unit tanpa tumpang tindih, prioritas promo > grosir > normal. UI: tab Produk & stok dengan panel "Atur" per produk (kategori, barcode paket, grosir, promo) dan pengelola kategori. Belum: impor CSV. |
| M3 Penjualan (jurnal, idempotensi, stok, kredit, PPN, nomor transaksi) | Sebagian (backend) | Ada: jurnal seimbang, idempotensi, stok FIFO/rata-rata dengan HPP dihitung sekali per produk, diskon total, nomor `TRX-YYYYMMDD-NNNN`, pembayaran CASH, TRANSFER, QRIS, DEBIT, dan CREDIT (CREDIT wajib pelanggan, piutang ditulis dalam transaksi yang sama), kembalian hanya dari tunai, PPN (nonaktif default; bila aktif, mode INCLUSIVE atau EXCLUSIVE dengan aturan bertanggal dan sumber). Belum: pembayaran piutang, pembulatan kas, dan UI pelanggan. |
| M4 Void, retur, penjaga Sampah | Selesai (backend dan UI, belum diuji di peramban) | Void penjualan dengan cek periode tertutup, shift tertutup, sudah diretur, dan piutang sudah dibayar. Retur sebagian (per baris, stok dikembalikan sekali, FIFO dibalik sesuai lapisan awal, idempotensi per kunci). Retur di tombol "Retur" pada Riwayat. Penjaga Sampah untuk jurnal penjualan dan item persediaan kasir. Belum: retur penjualan kredit (lihat keputusan 28). |
| M5 Stok/opname, shift, pelanggan, hold cart, pengaturan, verify_pin, laporan | Sebagian (backend dan UI) | Ada: shift (buka, tutup, kas masuk dan keluar, riwayat), pelanggan (CRUD, nonaktif, nama unik, saldo piutang, pembayaran piutang), keranjang tahan (maks 20), pengaturan kasir, PPN sebagai data bertanggal dan bersumber, laporan kasir dengan laba kotor dari HPP tersimpan. Belum: `verify_pin` (ambang PIN diskon tersimpan tetapi belum dipaksakan di UI), dan stok opname. |
| M6 Backup v27 + tes round-trip + tes beban | Belum dikerjakan | `backup.go` masih v26. Tes beban 5.000 produk / 2.000 transaksi belum ada. |
| M7 Frontend inti | Selesai (belum diuji di peramban) | `/shop` memuat tujuh tab: Kasir, Produk & stok, Riwayat, Shift, Pelanggan & piutang, Laporan, dan Pengaturan. Kasir memuat barcode satuan dan paket, grosir, promo, pelanggan dan kredit, keranjang tahan, pembayaran multi-metode, dan retur di Riwayat. |
| M8 Frontend lanjutan | Sebagian | UI sudah ada untuk kategori, barcode paket, grosir, promo, pelanggan, keranjang tahan, pengaturan, shift, dan laporan. Belum: impor CSV, stok opname, dan `verify_pin`. |
| M9 Struk dan ESC/POS | Belum dikerjakan | Struk di layar sudah ada (komponen `ShopReceipt`), tetapi belum ada PNG, PDF, berbagi, 58/80 mm, atau cetak Bluetooth. |
| M10 Native Android (printer, kamera) | Belum dikerjakan | Tidak ada perubahan manifest atau plugin Android. Gradle tidak tersedia di sandbox. |
| M11 Dokumentasi dan poles | Sebagian | Ada: `docs/kasir-schema.md`, `CHANGELOG.md` (1.1.3), bagian Modul Toko/Kasir di `README.md`, dan dokumen ini. Panduan pengguna belum ada. |
| M12 Verifikasi akhir | Belum dikerjakan | Lihat Verifikasi. Verifikasi akhir pada perangkat belum. |

## Keputusan agent

1. **Toolchain Go.** Go 1.25.4 dipasang ke `~/.local/go` (di luar repo) karena `go.mod` meminta Go 1.25. Sebelumnya Go dianggap tidak tersedia; itu tidak berlaku lagi.
2. **Akun kasir tidak ditambahkan lewat migrasi.** Brief meminta akun 2201, 4102, 5105, 5106 dibuat di migrasi v16. Itu bertentangan dengan tes yang ada: `payroll_test.go` membuat akun 2201 sendiri, dan `handlers_test.go` mengharapkan tepat 8 akun bawaan. Sesuai aturan brief bagian 0.5 (tes yang ada menang), migrasi hanya membuat tabel dan pengaturan. Akun dibuat idempoten oleh `db.EnsureShopAccounts` saat layanan kasir pertama kali memakainya.
3. **Konflik versi di tes.** Brief mewajibkan v16. Assert `user_version == 15` di `period_test.go` dan `tax_test.go` diubah menjadi 16. Tidak ada tes yang dilemahkan.
4. **Pemilihan kode akun.** Akun yang sudah ada hanya dipakai ulang bila nama, kategori, dan saldo normalnya sama persis. Selain itu dipilih kode bebas berikutnya dalam keluarga dua digit yang sama. Akun pengguna tidak pernah diubah.
5. **Cadangan pra-migrasi.** Sebelum migrasi dari skema di bawah 16, berkas `accupro-go-v21.enc` disalin byte per byte ke `accupro-go-v21.enc.pre-v16.bak`. Cadangan hanya dibuat sekali dan tidak pernah ditimpa.
6. **Pengaturan diskon PIN.** `discount_pin_threshold` default 0 berarti ambang dinonaktifkan. Diskon manual tidak meminta PIN kecuali pengguna mengatur ambang. Fitur PIN sendiri (`verify_pin`) belum dibuat.
7. **Nomor transaksi.** Format `TRX-YYYYMMDD-NNNN` (17 karakter). Nomor urut harian maksimal 9999. Penjualan ke-10000 pada hari yang sama ditolak dengan pesan jelas.
8. **Tarif PPN.** `rate_bps` dibatasi 0 sampai 10000 (100%). PPN nonaktif secara default dan tidak ada tarif yang ditulis sebagai konstanta. **Diperbarui:** layanan penjualan sekarang membaca `shop_tax_rules`. PPN hanya dihitung bila aturan yang berlaku pada tanggal transaksi aktif, dan mengaktifkannya wajib mengisi sumber. Tarif di tes hanya untuk menguji aritmetika. Tarif resmi belum diverifikasi, dan wajib diverifikasi sebelum PPN diaktifkan untuk pengguna.
9. **Refactor persediaan.** `PostInventory` dipecah menjadi `inventoryConsumeCost`, `applyInventoryTx`, dan `insertInventoryMovementTx`. Pesan galat dan urutan pengecekan dipertahankan. Untuk penjualan kasir ditambahkan `shopPlanConsumption`, yang menghitung HPP beberapa baris satu produk secara berurutan.
10. **Dokumen skema.** `docs/KASIR_SCHEMA.md` tidak ada di repo, jadi skema didokumentasikan di `docs/kasir-schema.md` (nama huruf kecil sesuai konvensi `docs/`).
11. **Seed akun tambahan setelah M1.** Akun 1301 (Persediaan Barang Dagang) dan 5107 (Harga Pokok Penjualan) ditambahkan ke daftar seed `EnsureShopAccounts`, bukan migrasi. Alasannya sama dengan keputusan 2.
12. **Penjualan menulis `shop_stock_events`, bukan `inventory_movements`.** `inventory_movements.journal_id` bersifat UNIQUE, sehingga satu penjualan multi-item tidak bisa ditulis ke sana. Pengecekan urutan tanggal stok membaca kedua tabel.
13. **Item persediaan produk kasir tidak bisa dipindahkan ke Sampah.** Jurnal penjualan dan jurnal pembatalan juga tidak bisa dipindahkan. Pengguna harus memakai pembatalan atau arsip produk.
14. **Rute kasir di `/shop`.** Atas permintaan pengguna, rute `/shop` sekarang menampilkan kasir, dan tautan sidebar "Toko / Kasir" mengarah ke `/shop`. Konsekuensinya, dua assertion di `release-polish.test.mjs` dan `shop-cashier.test.mjs` yang mengunci rute ke `ShopComingSoonPage` diperbarui. `ShopComingSoonPage.jsx` tetap ada karena `accounting-expansion.test.mjs` dan `release-polish.test.mjs` masih membaca isinya. Rute `/kasir` yang sempat ada sudah dihapus.
15. **Metode CREDIT.** **Diperbarui:** CREDIT sekarang diterima layanan penjualan. Syaratnya pelanggan terpilih. Piutang (`open_items` AR, akun 1201) ditulis dalam transaksi yang sama dengan jurnal penjualan. `CreateOpenItem` tidak dipakai karena membuat jurnal pendapatan kedua. Layar `/shop` belum menampilkan CREDIT.
16. **Tes kontrak frontend.** `tests/shop-cashier.test.mjs` memastikan setiap nama perintah yang dipanggil UI kasir terdaftar di dispatcher Go, UI tidak memakai dialog native atau `<select>` mentah, tidak ada em dash, katalog tidak dipanggil per scan, dan payload penjualan tidak membawa harga.
17. **Versi dinaikkan ke 1.1.0 atas persetujuan pengguna.** Brief melarang menaikkan versi, tetapi pengguna memilih 1.1.0 secara eksplisit setelah ditanya. Diubah: `package.json`, `package-lock.json` (dua entri), `android/app/build.gradle` (versionName 1.1.0, versionCode 1001000 mengikuti pola 1.0.0 = 1000000), dan dua tes yang mengunci versi. Tidak ada tag atau push.
18. **Perbaikan deadlock di `VoidShopSale`.** Koneksi SQLite hanya satu (`SetMaxOpenConns(1)`). Versi awal membuka kueri kedua saat baris pertama masih terbuka, sehingga tes macet sampai batas waktu. Baris sekarang dibaca dan ditutup dulu, baru kueri berikutnya dijalankan.
19. **Tag jurnal untuk penjualan dan void tidak ditulis.** `journal_tags.kind` hanya mengizinkan `ADJUSTMENT` dan `CLOSING`. Brief meminta tag untuk void dan retur. Mengubah CHECK berarti mengubah migrasi v16 yang sudah ada, atau menambah migrasi baru dengan tabel ulang. Keduanya keputusan desain, jadi dibiarkan. Penelusuran penjualan dan void tetap lewat `shop_stock_events` dengan posting key `shop:sale:<id>:<i>` dan `shop:void:<id>:<i>`, serta `shop_sales.journal_id` dan `void_journal_id`.
20. **Kas masuk dan keluar shift belum dijurnal.** Brief meminta akun beban yang dipilih pengguna. Pilihan itu belum ada di UI, jadi kas shift akan dicatat di `shop_shift_cash_movements` saja saat shift dikerjakan.
21. **Penjualan tanpa shift dibolehkan kecuali `require_shift` aktif.** Penjualan mengikat `shift_id` bila ada shift terbuka.
22. **HPP per produk, dibagi per baris.** Bila satu produk muncul di beberapa baris (misalnya lewat barcode paket dan barcode satuan), stok diambil sekali secara berurutan. Setiap baris menerima HPP dan lapisan FIFO sendiri, sehingga void memulihkan tepat. Ditemukan lewat tes: versi sebelumnya bisa memakai lapisan FIFO yang sama dua kali.
23. **Barcode paket.** Harga paket harus habis dibagi isi paket, supaya harga per unit berupa bilangan bulat. Barcode paket tidak ditampilkan sebagai barcode utama produk.
24. **Pembatalan ditolak** bila shift transaksi sudah ditutup, transaksi sudah diretur, atau piutangnya sudah dibayar. Periode yang sudah ditutup juga ditolak, untuk tanggal transaksi dan tanggal pembatalan.

25. **Versi 1.1.2 (kenaikan patch berurutan atas permintaan pengguna).** Pengguna meminta kenaikan patch untuk setiap pengiriman, mulai 1.1.2. Diubah: `package.json`, `package-lock.json` (entri teratas dan entri root), `android/app/build.gradle` (versionName 1.1.2, versionCode 1001002), README, CHANGELOG, dan tiga tes yang mengunci versi (`release-polish`, `capacitor-plugin-contract`).
26. **Kontrak `tests/shop-cashier.test.mjs` diubah dengan alasan.** Kontrak lama mengunci tiga hal: pencarian barcode persis, pemanggilan backend hanya `get_shop_products` dan `create_shop_sale`, dan payload `product_id: line.id`. Fitur baru (paket, shift, pelanggan, keranjang tahan, pengaturan) memerlukan pemuatan awal yang lebih banyak. Yang tetap dijaga: jalur scan, ketukan, dan ubah jumlah (`stockProblem` sampai sebelum `updatePayment`) tidak memanggil backend, dan payload penjualan tidak memuat harga. Pencarian barcode kini memeriksa barcode satuan dan paket dengan logika yang sama.
27. **Harga di keranjang adalah perkiraan klien.** `shopPricing.js` menyalin aturan prioritas (promo > grosir > paket > normal) hanya untuk tampilan. Payload penjualan tidak membawa harga, sehingga angka final selalu dihitung backend saat simpan. Diuji di `tests/shop-pricing.test.mjs` (5 tes).
28. **Retur penjualan kredit tidak didukung di UI maupun backend.** Metode pengembalian dana yang dipilih: tunai, transfer, QRIS, atau debit. Retur kredit ditolak backend karena piutangnya belum tentu sudah dibayar.
29. **Pembayaran piutang lewat tab Pelanggan.** Pembayaran memakai kunci idempotensi per form, metode tunai, transfer, QRIS, atau debit, dan jumlah boleh sebagian. Piutang yang sudah lunas tidak lagi tampil.
30. **Nama pelanggan unik tanpa memandang huruf besar-kecil, dan tidak bisa diubah bila sudah punya riwayat piutang.** Piutang dihubungkan lewat nama (`open_items.party`), jadi perubahan nama akan memutus hubungan itu. Ini ditolak di backend dan dijelaskan di form.
31. **Laporan default bulan berjalan dan PPN default nonaktif.** Tab Pengaturan menampilkan status PPN terakhir, memperingatkan agar tarif diverifikasi sebelum diaktifkan, dan mewajibkan sumber. Aplikasi tidak memeriksa peraturan dari internet.
32. **Menu Toko di sidebar utama.** Seksi "Toko" berisi tujuh item, masing-masing punya rute sendiri: `/shop` (Kasir), `/shop/produk`, `/shop/riwayat`, `/shop/shift`, `/shop/pelanggan`, `/shop/laporan`, dan `/shop/pengaturan`. Label "Mode toko" dihapus dan toggle di Pengaturan Usaha diberi nama "Menu Toko". Rute `/kasir` tidak ada. Alasan: keputusan 14 dan permintaan pengguna. Menu tetap disembunyikan bila toggle mati.
33. **Paket services dirapikan tanpa mengubah fungsi.** Enam file Toko dan tiga file tesnya pindah ke `internal/shop` (`services` tinggal 17 berkas non-tes dan 11 tes, dari 36). Logika pembukuan dan persediaan tetap satu implementasi: `services/shop_bridge.go` hanya mengekspor nama yang dipakai Toko (`ValidDate`, `ValidKey`, `PeriodClosed`, `CreateJournalTagged`, `ApplyInventoryTx`, `InventoryLayer`, `SQLRunner`, `SafeMax`, `LastStockDateSQL`). Tiga puluh delapan `case` Toko pindah dari `handlers.go` ke `handlers/shop_commands.go` lewat `dispatchShop`. Tiap `case` tetap `return`, dan dispatch Toko dipanggil sesudah pembersihan sampah yang sudah ada.
34. **Banner per halaman Toko dari gambar pengguna.** Enam banner (kasir, produk, riwayat, shift, pelanggan, laporan) dibuat ulang dari enam PNG yang diunggah pengguna. Banner Pengaturan (`pengaturan.webp`) tidak ada di unggahan, jadi dibuat dengan generator dan perlu diganti bila pengguna menyediakan gambar sendiri. `PageHeader` menerima prop `banner`.
35. **Aset PNG ke WebP.** Impor logo, banner sidebar, dan wallpaper di `src` pindah ke `.webp`. Lima PNG sumber dihapus dari `src`: `accupro-logo-horizontal.png`, `accupro-logo-stacked.png`, `accupro-logo-full.png`, `sidebar-banner.png`, dan `finance-wallpaper.png`. Semuanya masih tercatat di git (HEAD) dan bisa dipulihkan. Tes `navigation` kini memastikan wallpaper PNG tidak ada. PNG launcher dan splash Android tetap PNG, karena itu artefak platform.
36. **Versi 1.1.3 (kenaikan patch berurutan).** Diubah: `package.json`, `package-lock.json` (entri teratas dan entri root), `android/app/build.gradle` (versionName 1.1.3, versionCode 1001003), README, CHANGELOG, dan tiga tes yang mengunci versi.
37. **Layout responsif untuk tablet dan Chromebook (1.1.4).** Sidebar tetap terlihat (docked) pada `(min-width: 64rem)`, yaitu 1024 px ke atas, lewat `src/hooks/useMediaQuery.js`. Di bawah itu tetap drawer. `FloatingBar` memakai `left-72` saat docked. Lebar konten `max-w-3xl`, lalu `max-w-4xl` di md dan `max-w-6xl` di xl. Kasir memakai dua kolom di xl (1280 px). Menu Cepat berupa strip geser di bawah md, grid 6 kolom di md, dan 8 kolom di xl. Manifest Android tidak diubah: orientasi tidak dikunci dan `configChanges` sudah memuat `orientation` serta `screenSize`. Tes: `tests/responsive-layout.test.mjs` (5 tes).
38. **Versi per pengiriman.** Responsif dikirim sebagai 1.1.4 (`accupro-v1.1.4.zip`). Penghapusan lisensi dikirim sebagai 1.1.5 (`accupro-v1.1.5.zip`), sesuai aturan kenaikan patch berurutan. Yang diubah: `package.json`, `package-lock.json` (entri teratas dan entri root), `android/app/build.gradle` (versionName 1.1.5, versionCode 1001005), README, CHANGELOG, dan tiga tes yang mengunci versi. Entri lain di lockfile yang kebetulan 1.1.4 tidak diubah.
39. **Sistem lisensi dan langganan dihapus (1.1.5).** Atas permintaan pengguna: aplikasi gratis, semua fitur terbuka. Dihapus: gerbang `RequireLicense` di dispatcher; perintah `get_license_status`, `activate_license`, dan `clear_license`; `services/license.go` dan tesnya; `LicensePayload`; `cmd/keygen`, `cmd/mint_license`, `gen_key.go`; berkas embedding kunci di `mobile/`; `src/hooks/useLicense.js`, `LicenseActivation.jsx`, `PaidGate.jsx`, `PriceListPage.jsx`, `src/config/pricing.js`; rute `/pricelist`; pengingat lisensi di notifikasi; langkah CI untuk `ACCU_PUBLIC_KEY_HEX`, `VITE_ADMIN_WHATSAPP`, generate kunci, dan tag `accupro_release_key`. Teks UI dan komentar yang menyebut lisensi ikut dibersihkan. Yang tetap: `DevDeviceID` dan `DeviceID` (dipakai `get_device_id` dan server dev), tabel `license_state` (skema lama tidak boleh diubah), `mutates()`, dan signature gomobile `Init`, `Invoke`, `BiometricSet`, `BiometricUnlock`. Parameter kunci publik di `Init` diabaikan, bukan dihapus, supaya ABI Android tidak berubah. `Engine.New` kehilangan parameter kunci karena itu API Go internal, bukan export gomobile. Perubahan kontrak tes: `tests/custom-ui.test.mjs` tidak lagi memeriksa `SettingsPage` untuk dialog konfirmasi, karena halaman itu tidak punya aksi destruktif setelah kartu lisensi dihapus. `tests/key-embedding.test.mjs` dihapus. `tests/local-notifications.test.mjs` disesuaikan. Dua tes lain mengunci versi 1.1.5.
40. **Zip 1.1.5 tidak memuat artefak hasil `cap sync`.** `android/app/src/main/assets/` (termasuk `public/`), `res/xml/config.xml`, dan `capacitor-cordova-android-plugins/` di-ignore Git dan dibangun ulang CI (`npm run build` lalu `npx cap sync android`). Zip 1.1.4 ikut membawa bundel lama yang masih memuat halaman lisensi. Zip 1.1.5 hanya berisi berkas yang dilacak Git atau tidak diabaikan. `.env.termux` tetap dikecualikan. Mode `android/gradlew` sempat berubah menjadi 644 saat pekerjaan lisensi. Sudah dikembalikan ke 755 supaya CI tidak gagal dengan Permission denied.

## Verifikasi

Hanya yang sudah dijalankan dan lulus yang dicantumkan sebagai lulus. Go dijalankan dari `backend-go` dengan Go 1.25.5. Toolchain 1.25.4 di `~/.local/go` sudah tidak ada di sandbox, jadi 1.25.5 dipasang ulang dari go.dev ke lokasi yang sama. Frontend dijalankan di Node v20.20.2, di bawah syarat proyek (`>=22.22.0`), sehingga hasilnya belum memenuhi syarat versi resmi. Node 22.22 tidak tersedia di sandbox.

### Backend (Go)

- `go vet ./...`: **exit 0**.
- `gofmt -l .`: hanya `internal/services/tax.go`. File itu tidak diubah dan sudah bermasalah sebelumnya.
- `GOFLAGS=-p=1 go test ./... -count=1`: **exit 0**. Paket `internal/db`, `internal/handlers`, `internal/services`, dan `mobile` lulus. Termasuk `TestShopCommandsRouteThroughInvoke` (`handlers/shop_handlers_test.go`), yang menjalankan perintah shift, kas, pelanggan, pengaturan, laporan, piutang, dan retur lewat `Invoke`.
- `go test ./internal/shop/ -count=1 -v`: **exit 0, 22 tes PASS** (tes Toko pindah dari `services` pada keputusan 33). Termasuk shift dan kas, retur sebagian dengan stok sekali restore, FIFO dengan PPN inklusif, retur kredit ditolak, idempotensi retur, laporan dan piutang, katalog dengan paket dan grosir, serta `TestShopCustomerRenameAllowedWithoutHistoryAndPaidItemLeaves` (rename tanpa riwayat diizinkan, piutang lunas hilang dan saldo nol).
- Nama pelanggan duplikat dan penolakan rename saat ada riwayat piutang juga diuji di `TestShopReportReceivablesAndCustomerRules`. Saldo piutang memakai `settled` dan dicek di tes yang sama.

### Frontend (Node v20.20.2)

- `npm test` (1.1.5): **65 dari 65 lulus** (exit 0, Node v20.20.2). Termasuk 5 tes `shop-pricing`, 5 tes `shop-cashier`, dan 5 tes `responsive-layout`.
- `npm run lint`: **exit 0** (sebelumnya `eslint .` juga exit 0).
- `npx vite build`: **exit 0** (1.02 s). Ada peringatan ukuran chunk di atas 500 kB.
- `go vet ./...`: **exit 0**. `gofmt -l .`: hanya `internal/services/tax.go`, masalah lama yang tidak disentuh.
- `go test ./... -count=1`: **exit 0**. Paket `db`, `handlers`, `services`, `shop`, dan `mobile` lulus.
- Uji end-to-end `/api/invoke` di server dev (data sementara di luar repo, tanpa lisensi): **11 dari 11 langkah sesuai**. Langkah itu mencakup simpan produk, stok masuk, buka shift, penjualan tunai (HPP 16.000 untuk 2 x 8.000), daftar penjualan, laporan, dan void. Perintah `get_license_status`, `activate_license`, dan perintah tak dikenal dijawab HTTP 400 "unknown command".
- Peramban Chromium 131 (Playwright 1.49.1) lewat Vite dengan `VITE_ACCUPRO_BACKEND=http` ke server dev: 4 ukuran layar (390, 768, 1024, dan 1366 px) x 3 rute (`/`, `/shop`, `/settings`). Tidak ada overflow horizontal dan tidak ada error konsol. Teks lisensi tidak muncul. Dua screenshot diperiksa mata: Beranda di Chromebook 1366 px dengan sidebar docked dan grid Menu Cepat, serta Kasir di tablet potret 768 px. Pemeriksaan visual sidebar di ukuran lain belum dilakukan.
- Catatan: di peramban tanpa jalur HTTP dev, aplikasi menampilkan "Fitur ini belum tersedia di pratinjau". Itu perilaku bawaan `capacitorBridge.js`, bukan regresi.
- `npx eslint .`: **exit 0**.
- `npx vite build`: **exit 0**. Ada peringatan ukuran chunk di atas 500 kB. Peringatan itu tidak menggagalkan build.

### Belum dijalankan

- **Interaksi `/shop` di peramban**: belum dijalankan. Hanya tampilan awal yang diperiksa lewat screenshot. Tidak ada penjualan atau scan yang diklik di peramban.
- **Menu Toko di sidebar dan banner per halaman**: belum dibuka di peramban. Banner dicek hanya lewat berkas. Banner Pengaturan sudah dilihat dan tampak wajar, tetapi belum dilihat dalam layout.
- **Routing perintah Toko lewat `/api/invoke`**: sekarang dijalankan end-to-end di server dev (lihat Verifikasi, 11 dari 11). Bukti tes Go tetap ada di `TestShopCommandsRouteThroughInvoke`.
- **Node 22.22 atau lebih baru**: belum dijalankan (sandbox memakai Node 20.20.2).
- **Gradle dan build APK**: belum dijalankan. Gradle tidak tersedia di sandbox.
- **Tes beban** (5.000 produk, 2.000 transaksi): belum dibuat dan belum dijalankan.
- **Tes migrasi dengan data nyata**: belum dijalankan.
- **Tes ESC/POS, kamera, scanner USB/Bluetooth, dan printer fisik**: belum dibuat.
- **Backup v27 dan restore dari v26**: belum dikerjakan.
- **`gomobile bind` dan AAR di sandbox**: belum dijalankan setelah penghapusan lisensi. Sandbox tidak memiliki gomobile. Perubahan `mobile/bridge.go` baru divalidasi lewat `go vet` dan `go test ./mobile`.
- **Build APK 1.1.5 dan `cap sync`**: belum dijalankan. Gradle tidak tersedia di sandbox.
- **Node 22.22 atau lebih baru**: masih belum dijalankan. Sandbox memakai Node 20.20.2, yang di bawah syarat proyek.
- **Tes di tablet atau Chromebook fisik**: belum dijalankan. Verifikasi responsif hanya di Chromium headless dengan viewport.
- **Playwright tanpa mock**: Chromium memakai backend dev asli, sehingga data di layar berasal dari server dev, bukan dari Android.

## Belum teruji di perangkat

Pemasangan APK, upgrade dari data v1.0.0 nyata, scan kamera, scanner USB/Bluetooth fisik, cetak thermal pada printer fisik, kinerja pada HP kelas bawah, dan restore backup di perangkat. Semua belum teruji.

## Batasan yang diketahui

Mengikuti bagian 2 brief: produk jasa dan kuantitas desimal tidak didukung, penjualan timbang tidak ada, pembulatan tunai tidak ada, hanya satu perangkat, tanpa multi-pengguna, tanpa Excel, tanpa foto produk, tanpa promo bertumpuk, tanpa server/client, tanpa sinkronisasi, tanpa cloud, tanpa multi-toko, tanpa member atau poin, tanpa EDC, QRIS dinamis, PPOB, F&B, dan pembelian kredit ke supplier.

Tambahan untuk kondisi saat ini:
- PPN dihitung di backend bila aktif, tetapi default nonaktif dan tarif resmi belum diverifikasi.
- Retur penjualan kredit tidak didukung (keputusan 28).
- Kas masuk dan keluar shift belum dijurnal (keputusan 20).
- `verify_pin` belum ada. Ambang PIN diskon tersimpan tetapi belum dipaksakan.
- Tag jurnal untuk penjualan dan void tidak ditulis (keputusan 19).
- Struk hanya tampil di layar. Cetak, PNG, PDF, berbagi, dan ESC/POS belum ada.
- Impor CSV dan stok opname belum ada.
- Backup v27 belum ada. Backup masih v26 dan belum memuat tabel kasir.

## Langkah berikutnya

1. Uji interaksi `/shop` (penjualan, scan, shift, dan retur) di peramban atau perangkat. Catat hasilnya di bagian Verifikasi.
2. Backup v27 dengan restore dari v26, serta tes round-trip.
3. Tes beban (5.000 produk, 2.000 transaksi) dan pengukuran waktu simpan.
4. `verify_pin` dan impor CSV, bila masuk scope rilis.
5. M9 sampai M10: struk, ESC/POS, dan plugin Android. Verifikasi butuh perangkat.
6. Menjalankan ulang seluruh pemeriksaan di Node 22.22 atau lebih baru dan mencatat hasilnya di sini.
