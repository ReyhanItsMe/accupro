# AccuPro 0.23.1 — source checkpoint

> Arsip status patch UI 0.23.1; koneksi modul 0.24.0 dan saldo awal fiskal 0.25.0 dan warna wallpaper terbaru ada di [CHANGELOG.md](CHANGELOG.md) serta [RELEASE_STATUS_0.25.0.md](RELEASE_STATUS_0.25.0.md).

**Belum menjadi APK/rilis produksi.** Versi 0.23.1 berisi pembaruan UI di atas source checkpoint 0.23.0. Tidak ada perubahan backend pajak atau skema SQLite pada pembaruan ini.

## Perubahan UI

- Input `type="month"` diganti pemilih bulan/tahun bermerek dengan popup, rentang `min`/`max`, dan aksi Hapus/Batal/Setel. Halaman penutupan buku tidak lagi membuka wheel picker native WebView.
- `Select` tidak memfokus otomatis ke kolom pencarian ketika dialog dibuka. Pencarian dan keyboard baru aktif setelah tombol **Cari pilihan** ditekan.
- Item sidebar tidak lagi tampil berurutan satu per satu; panel drawer tetap bergeser masuk.
- Dialog memakai animasi spring/pop singkat dan tetap menghormati `prefers-reduced-motion`.
- Kartu judul halaman memakai tiga wallpaper offline yang dibagi per kelompok modul.

## Validasi lokal

- `npm run lint`: lulus.
- `npm test`: 19/19 lulus, termasuk kontrak pemilih bulan, pencarian Select, sidebar, animasi popup, dan wallpaper bersama.
- `npm run build`: lulus.
- `npx cap sync android`: lulus; aset web Android diperbarui.
- Backend Go tidak berubah pada 0.23.1; pengujian Go, vet, dan cross-build arm64 tercatat pada [status 0.23.0](RELEASE_STATUS_0.23.0.md).

## Batasan rilis

Tidak ada build Gradle lokal, APK, uji perangkat/upgrade, validasi tanda tangan, atau hasil GitHub Actions untuk 0.23.1. CI memerlukan public key aplikasi serta secrets keystore/signing yang tidak disimpan di source ZIP. Batas kompatibilitas database lama, backup v0.20, SAF, biometrik, dan cakupan pajak tetap seperti dijelaskan dalam [status 0.23.0](RELEASE_STATUS_0.23.0.md). Jangan anggap checkpoint ini aman untuk upgrade produksi sebelum gerbang migrasi dan tes perangkat selesai.
