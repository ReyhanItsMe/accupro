# Skema Kasir (migrasi v16)

Dokumen ini menjelaskan tabel modul Toko/Kasir yang ditambahkan oleh migrasi **v16**. Sumber kebenaran ada di `backend-go/internal/db/shop_schema.go` (konstanta `shopSchemaV16`). Dokumen ini harus ikut diperbarui jika DDL berubah.

Status tiap bagian ditulis jujur: **aktif** berarti ada logika layanan dan tes Go; **skema saja** berarti tabelnya ada tetapi belum ada logika layanan.

## Prinsip

- **Uang** disimpan sebagai `INTEGER` rupiah utuh. Setiap nilai dibatasi `9007199254740991` (batas aman integer JavaScript).
- **Append-only.** Penjualan hanya boleh berubah dari `COMPLETED` ke `VOID`. Retur dan koreksi selalu menambah baris baru.
- **Pembukuan lewat jurnal.** Setiap penjualan, pembatalan, dan pembelian stok membuat satu jurnal dengan `posting_key` yang unik.
- **Harga dibaca dari database.** Klien tidak pernah mengirim harga. Nilai diambil dari `shop_products` pada saat transaksi.
- **Migrasi bersifat aditif.** Migrasi v5 sampai v15 tidak diubah.
- **Akun kasir tidak dibuat di migrasi.** Akun 1301 dan 5107 serta akun pendukung lain dibuat idempoten oleh `db.EnsureShopAccounts` saat layanan kasir pertama kali dipakai. Pemetaan disimpan di `app_settings` dengan kunci `shop.accounts.v1`.

## Tabel

| Tabel | Status | Isi |
|---|---|---|
| `shop_categories` | aktif | Kategori produk, nama unik. Dipasang ke produk lewat `SetShopProductCategory`. Kategori yang masih dipakai tidak bisa dihapus. |
| `shop_customers` | aktif | Pelanggan. Saldo piutang dihitung dari `open_items` berjenis AR. Belum ada tampilan di UI. |
| `shop_shifts` | skema saja | Shift kasir. Satu shift terbuka dijaga oleh indeks unik parsial. Saat ditutup, selisih kas wajib terisi. |
| `shop_products` | aktif | Produk. `sku` unik. `tracks_stock=1` mewajibkan `inventory_item_id` (satu produk satu item persediaan). `price` harus lebih dari nol. |
| `shop_product_barcodes` | aktif | Barcode satuan (pengali 1) dan barcode paket (pengali dan harga paket). Harga paket harus habis dibagi isi paket. Penyimpanan produk tidak menghapus barcode paket. |
| `shop_wholesale_prices` | aktif | Harga grosir, maksimal tiga tier per produk. Jumlah naik dan harga turun, dan harus di bawah harga normal. |
| `shop_product_promotions` | aktif | Promo persen (basis poin) atau potongan per unit, dengan rentang tanggal. Promo pada satu produk tidak boleh tumpang tindih. Prioritas: promo, lalu grosir, lalu harga normal (atau harga paket). |
| `shop_tax_rules` | aktif, nonaktif secara default | Aturan PPN sebagai data, bertanggal dan bersumber. Penjualan hanya menghitung PPN bila aturan yang berlaku pada tanggal transaksi aktif. Mengaktifkan PPN wajib mengisi sumber. Tarif belum diverifikasi terhadap peraturan terkini. |
| `shop_sales` | aktif | Header transaksi. `number` berformat `TRX-YYYYMMDD-NNNN` (17 karakter). `idempotency_key` unik. Status `COMPLETED` atau `VOID`. |
| `shop_sale_lines` | aktif | Baris penjualan dengan snapshot nama, SKU, satuan, dan harga. Menyimpan `fifo_layers_json` dan `cost_amount` untuk HPP serta pemulihan saat void. |
| `shop_sale_payments` | aktif | Pembayaran per metode, termasuk CREDIT. CREDIT mewajibkan pelanggan dan membuat piutang (`open_items` AR) dalam transaksi yang sama dengan jurnal penjualan. |
| `shop_returns` | skema saja | Header retur. Kunci idempoten unik. |
| `shop_return_lines` | skema saja | Baris retur yang mengacu ke `shop_sale_lines`. |
| `shop_held_carts` | aktif (layanan saja) | Keranjang yang ditahan, disimpan sebagai JSON. Maksimal 20. Belum dipakai UI. |
| `shop_shift_cash_movements` | skema saja | Kas masuk dan keluar selama shift. |
| `shop_stock_events` | aktif (sebagian) | Catatan pergerakan stok dari penjualan dan pembatalan (`SALE`, `VOID`). Dipakai karena `inventory_movements.journal_id` bersifat unik dan satu penjualan bisa memiliki banyak baris. Nilai `RETURN`, `INITIAL`, dan `ADJUSTMENT` belum dipakai. Stok masuk dari pembelian tetap lewat `PostInventory` ke `inventory_movements`. |

## Constraint penting

- `shop_sales.number`: panjang 17 dan diawali `TRX-`.
- `shop_sales`: `status='COMPLETED'` harus tanpa `void_journal_id`. `status='VOID'` harus memiliki `void_journal_id`.
- `shop_shifts`: shift yang ditutup wajib memiliki `expected_cash`, `counted_cash`, dan `difference`. Shift terbuka tidak boleh memilikinya.
- `shop_product_promotions`: `ends_on` tidak boleh lebih awal dari `starts_on`. Promo persen maksimal 10000 (100%).
- `shop_tax_rules.rate_bps`: 0 sampai 10000.
- `shop_sale_lines.returned_qty` dan `returned_cost` tidak boleh melebihi jumlah dan biaya asli.

## Aturan layanan (yang sudah aktif)

- **Nomor transaksi.** Urutan harian maksimal 9999. Penjualan ke-10000 pada hari yang sama ditolak dengan pesan yang jelas.
- **Diskon.** Dibagi ke setiap baris secara proporsional. Sisa pembulatan masuk ke baris terbesar. Pendapatan dicatat bersih setelah diskon.
- **Kembalian.** Hanya boleh berasal dari pembayaran tunai.
- **Jurnal penjualan.** Baris jurnal digabung per akun dan sisi, dengan batas 100 baris. Posting key `shop:sale:<saleID>:<i>`.
- **Void.** Membalik jurnal baris demi baris, memulihkan lapisan FIFO berdasarkan id, dan mencatat `shop_stock_events` dengan kind `VOID`. Posting key `shop:void:<saleID>:<i>`.
- **Idempotensi.** Kunci yang sama mengembalikan transaksi yang sudah ada tanpa membuat jurnal kedua.
- **Piutang.** Penjualan CREDIT dan pembatalannya menulis atau menghapus `open_items` dalam satu transaksi. Pembatalan ditolak bila piutang sudah dibayar.
- **PPN.** Mode `INCLUSIVE` memisahkan pajak dari harga, mode `EXCLUSIVE` menambahkannya. Pajak dibagi ke baris secara proporsional, dengan sisa pembulatan ke baris terbesar. Jika aturan nonaktif, PPN nol.
- **Stok per produk.** Beberapa baris dari satu produk dihitung HPP-nya sekali, berurutan, terhadap keadaan stok yang sama. Setiap baris mendapat lapisan FIFO sendiri agar pembatalan memulihkan tepat.
- **Penjaga Sampah.** Jurnal penjualan dan void tidak bisa dipindahkan ke Sampah. Item persediaan yang menjadi sumber produk kasir juga tidak bisa dipindahkan.

## Yang belum ada (lihat batasan di RELEASE_STATUS_KASIR.md)

Retur, shift (pembukaan, penutupan, dan kas masuk atau keluar), laporan kasir, dan verify_pin belum memiliki logika layanan. Tampilan UI untuk kategori, barcode, grosir, promo, pelanggan, dan keranjang tahan juga belum ada. Tabel-tabelnya sudah ada agar migrasi tidak perlu diubah lagi saat fitur tersebut dikerjakan.
