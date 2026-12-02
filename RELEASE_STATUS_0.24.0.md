# AccuPro 0.24.0 — source checkpoint

**Belum menjadi APK/rilis produksi.** 0.24.0 adalah pembaruan fitur integrasi workflow akuntansi dan palet UI, di atas patch UI 0.23.1.

## Koneksi modul yang diperbarui

- Menu Invoice dan Tagihan kini memakai layanan `create_open_item` / `pay_open_item` yang sama dengan Piutang dan Utang. Semua menghasilkan jurnal double-entry di Go SQLite: invoice mendebit piutang `1201` dan mengkredit akun pendapatan; tagihan mendebit akun beban dan mengkredit utang `2101`; pembayaran mem-post ke kas/bank dan mengurangi item yang sama.
- Dashboard, Statistik, laporan, Buku Besar, ekspor jurnal, serta pengingat jatuh tempo membaca transaksi/subledger yang sudah terhubung. Total AR/AP tidak ditambahkan lagi ke laporan di luar jurnalnya.
- Arsip browser lama tetap dapat dilihat melalui rute legacy yang baca-saja. Data itu tidak diimpor otomatis karena akun lawan dan tanggal transaksi tidak tersimpan cukup untuk membuat jurnal yang dapat dipercaya.
- Bridge browser memakai `/api/invoke` same-origin; Vite mem-proxy ke Go, bukan browser yang memanggil `127.0.0.1` langsung.
- Wallpaper mint/hijau untuk kartu operasi dialihkan ke palet biru AccuPro.

## Validasi lokal

- `npm run lint`: lulus.
- `npm test`: 22/22 lulus, termasuk route Invoice/Tagihan → subledger, Statistik/Pengingat → AR/AP SQLite, proxy same-origin, dan arsip legacy baca-saja.
- `npm run build`: lulus.
- `npx cap sync android`: lulus; aset web Android tersinkron.
- `GOMEMLIMIT=256MiB go test -p 2 ./...`: lulus.
- Smoke test HTTP melalui proxy Vite dengan database/license sementara: posting invoice dan tagihan + pembayaran parsial menghasilkan 4 jurnal; saldo terbuka AR Rp600 dan AP Rp300, selisih subledger–buku besar keduanya nol, serta laporan kumulatif aset Rp800, kewajiban Rp300, laba Rp500. Akses langsung lintas-origin ke Go ditolak.
- `git diff --check`: lulus.

## Batasan rilis

Tidak ada build Gradle lokal, APK, uji perangkat/upgrade, validasi tanda tangan, atau hasil GitHub Actions untuk 0.24.0. CI memerlukan public key aplikasi serta secrets keystore/signing yang tidak disimpan dalam source ZIP. Batas kompatibilitas upgrade database lama, backup v0.20, SAF, biometrik, dan cakupan pajak tetap seperti pada [status 0.23.0](RELEASE_STATUS_0.23.0.md). Modul Kasir tetap placeholder. Jangan anggap source checkpoint ini sebagai bukti aman untuk upgrade produksi.
