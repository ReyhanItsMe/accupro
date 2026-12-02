> **ARSIP CHECKPOINT SEBELUM 0.23.0.** Temuan backup tidak lengkap yang disebut di bawah telah diperbaiki untuk snapshot baru v0.23; lihat [RELEASE_STATUS_0.25.0.md](RELEASE_STATUS_0.25.0.md). Ini bukan laporan status terbaru.

# AccuPro — status perluasan akuntansi (checkpoint pengembangan)

**Bukan rilis lengkap dari 11 fitur. Jangan dipakai untuk pelaporan pajak resmi atau upgrade APK produksi.** Keadaan pada 30 November 2026 (Asia/Jakarta). Kode baru belum diverifikasi pada APK/perangkat fisik; hasil GitHub Actions setelah perbaikan HTTP 429 belum diketahui.

## Yang sudah diimplementasikan di Go SQLite terenkripsi dan UI

1. **Bagan akun:** tambah akun, ubah nama/status/grup; kategori/kode tetap demi referensi jurnal lama. Akun terpakai tak bisa dinonaktifkan.
2. **Neraca saldo:** seluruh akun sebelum/sesudah penyesuaian; jurnal penutup dikeluarkan dari worksheet.
3. **Penyesuaian & penutupan:** preview, fingerprint konfirmasi, kunci idempoten, jurnal penutup dan pengunci periode atomik; penyesuaian manual (bukan generator akrual otomatis). Penyusutan periodik ada di modul aset.
4. **Piutang/utang:** tombol cepat masuk ke halaman baru yang memposting invoice/tagihan serta pembayaran parsial ke jurnal; aging 0, 1–30, 31–60, 61–90, >90 hari; selisih dengan saldo akun pengendali ditampilkan. Catatan browser lama tetap bisa dibuka di `/tools/legacy/receivable` dan `/tools/legacy/payable`, **tidak otomatis diimpor**.
5. **Persediaan/HPP:** stok per SKU dengan metode FIFO atau rata-rata tertimbang saat membuat produk; pembelian/penjualan *tunai* memposting jurnal aset, pendapatan, HPP. Bukan POS dan belum ada retur, transfer lokasi, pajak penjualan atau pembelian kredit terhubung ke item.
6. **Aset tetap:** pembelian dan penyusutan garis lurus atau saldo menurun ganda; umur/residu dapat disetel per aset, preview dan posting satu bulan per aset, urut dan unik. Tidak mencakup pelepasan/penjualan aset, perubahan estimasi atau konvensi pajak depresiasi.
7. **Bank/kas kecil:** tandai mutasi rekening bank 1102 sudah klir, preview selisih dan rekonsiliasi tersimpan saat seimbang; kas kecil memakai akun 1103 yang perlu dibuat, dana awal/isi ulang/pengeluaran terjurnal.
9. **Anggaran/rasio:** anggaran bulanan per akun pendapatan/beban dan realisasi dari semua jurnal (tanpa jurnal penutup); rasio utang/aset, margin bersih dan laba/aset akhir bulan. Rasio bukan analisis keuangan lengkap.
10. **Laporan perubahan modal:** ekuitas awal + mutasi modal nonpenutup + laba periode = ekuitas akhir; sumber langsung dari SQLite. Tiga laporan lama tetap ada; tampilan jurnal tidak lagi diam-diam berhenti pada 500 transaksi (batas eksplisit 100.000).
11. **Payroll sederhana:** karyawan, gaji/tunjangan/potongan, jurnal gaji sekali per karyawan/bulan. **PPh 21 masih diisi manual** dan bukan kalkulasi resmi.

**Mode Toko/Kasir:** sakelar di Profil Usaha mengungkap menu sidebar. **Halaman kasir satu-satunya placeholder** dan tidak punya transaksi POS. Setelan sakelar disimpan di localStorage seperti setelan frontend lain; data akuntansi baru disimpan di Go SQLite.

## Belum selesai — fitur 8 (pajak) dan validasi produk

- **PPh 21 pegawai tetap**: tarif efektif bulanan A/B/C dan rekonsiliasi masa pajak terakhir menurut PP 58/2023 dan PMK 168/2023 belum dikodekan atau diintegrasikan secara otomatis ke payroll. Kolom manual payroll bukan pengganti kalkulator pajak.
- **PPh final UMKM 0,5%**: belum ada engine eligibility, ambang omzet, masa berlaku, akumulasi usaha lain, maupun jurnal otomatis. Penting: **PP 20/2026** mengubah PP 55/2022, sehingga asumsi lama tentang masa berlaku tidak boleh digunakan begitu saja.
- Belum ada pengujian migrasi pada data SQLCipher v0.20 sungguhan atau APK Android terpasang; tidak ada APK yang dihasilkan lokal. Jangan mengganti APK lama sebelum cadangan portabel dan uji di perangkat selesai.
- Fitur penuh pada modul di atas memerlukan pengujian akuntansi/UX tambahan (misalnya transaksi kredit berbasis stok, perlakuan retur, pelepasan aset, pembatasan input jadwal bank). Nama metode penyusutan saldo menurun ganda adalah metode pembukuan sederhana, bukan jaminan penyusutan fiskal.

## Migrasi dan pengujian

- SQLite `PRAGMA user_version` dinaikkan **secara aditif dari 4 menjadi 11**: tabel baru terpisah; jurnal/entry lama tidak diubah. Test membuat citra v4 yang masih berisi jurnal, lalu upgrade dan memeriksa jurnal tetap ada. Kunci unik mencegah posting penutup, penyusutan per aset/bulan, gaji per karyawan/bulan, dan pembukuan modul lain berulang.
- `modernc.org/sqlite` dinaikkan dari v1.36.3 ke **v1.57.0**, tetap murni Go dan Go 1.25. Upgrade ini juga menghindari crash `Deserialize` saat DB lama bertambah besar melalui migrasi; kasus reopen/upgrade diuji.
- Verifikasi lokal: `GOMEMLIMIT=256MiB go test -p 2 ./...` (Go backend), lint, **27/27** tes Node, build Vite, dan `GOOS=android GOARCH=arm64 go build -p 2 ./mobile` lulus. **Gradle/APK dan pengujian Android tidak dilakukan.**

### Sumber pajak untuk implementasi berikutnya

- PP 58/2023 lampiran TER A/B/C: https://jdih.kemenkeu.go.id/api/download/e47c3fc4-a912-4bf1-bcad-335fee3f71f8/2023pp058.pdf
- PMK 168/2023 aturan pegawai tetap & masa akhir: https://www.pajak.go.id/en/node/104821
- PP 20/2026 pembaruan UMKM: https://jdih.kemenkeu.go.id/dok/pp-20-tahun-2026/files

Gunakan dokumen hukum primer dan contoh uji fiskal tervalidasi sebelum pajak otomatis diaktifkan. Sampai saat itu, **jangan beri label 'resmi' pada angka pajak aplikasi**.
