/**
 * Penjelasan per form untuk pengguna awam. Setiap form punya tiga bagian:
 * isi (apa saja yang ada di form), cara (langkah mengisi), dan fungsi (untuk apa form ini).
 * Tulis dengan bahasa sehari-hari. Hindari istilah teknis dan singkatan yang tidak dijelaskan.
 */
export const FORM_HELP_AREAS = ['Pembukuan', 'Piutang & utang', 'Kas & bank', 'Gaji & pajak', 'Barang & aset', 'Toko & kasir', 'Kalkulator & alat', 'Data & pengaturan']

export const FORM_HELP = [
  // Pembukuan
  {
    id: 'journal-new', area: 'Pembukuan', title: 'Jurnal Baru',
    isi: 'Tanggal transaksi, keterangan singkat, lalu beberapa baris. Setiap baris berisi akun, jumlah Debit, dan jumlah Kredit.',
    cara: ['Isi tanggal dan keterangan, misalnya "Bayar sewa bulan November".', 'Pilih akun untuk baris pertama, lalu isi jumlahnya di Debit atau Kredit.', 'Tambah baris bila transaksi punya lebih dari dua akun.', 'Pastikan total Debit sama dengan total Kredit, lalu simpan.'],
    fungsi: 'Mencatat setiap uang atau barang yang masuk dan keluar. Debit dan Kredit harus sama besar supaya laporan keuangan seimbang. Debit biasanya berarti uang atau barang bertambah, Kredit berarti utang atau pendapatan bertambah.',
  },
  {
    id: 'adjustment', area: 'Pembukuan', title: 'Penyesuaian',
    isi: 'Tanggal, keterangan, jumlah Debit, dan jumlah Kredit. Ada pratinjau sebelum disimpan.',
    cara: ['Pilih tanggal akhir bulan, misalnya tanggal terakhir di bulan itu.', 'Tulis alasannya di keterangan, misalnya "Penyusutan peralatan" atau "Biaya listrik yang belum dibayar".', 'Isi jumlah Debit dan Kredit yang sama besar, lalu lihat pratinjaunya.', 'Simpan bila sudah benar.'],
    fungsi: 'Dipakai di akhir bulan untuk mencatat hal yang belum tercatat otomatis, seperti biaya yang sudah terjadi tetapi belum dibayar, atau nilai barang yang berkurang.',
  },
  {
    id: 'period-close', area: 'Pembukuan', title: 'Penutupan buku',
    isi: 'Periode yang mau ditutup (format tahun dan bulan, misalnya 2026-11) dan akun modal tujuan untuk menampung hasil usaha.',
    cara: ['Isi periode dengan format tahun-bulan.', 'Pilih akun modal tempat hasil usaha dipindahkan.', 'Lihat pratinjau. Pastikan laba atau rugi sudah sesuai.', 'Tutup periode hanya setelah semua transaksi bulan itu selesai dicatat.'],
    fungsi: 'Menutup satu bulan atau tahun pembukuan. Hasil usaha bulan itu dipindahkan ke modal, lalu angkanya dianggap final.',
  },
  {
    id: 'accounts', area: 'Pembukuan', title: 'Tambah akun (Bagan akun)',
    isi: 'Kode angka, nama akun, kategori (misalnya kas, bank, pendapatan, atau beban), grup bebas, dan saldo normal.',
    cara: ['Isi kode angka yang belum dipakai, misalnya 1101 untuk kas.', 'Beri nama yang mudah dikenali, misalnya "Kas toko".', 'Pilih kategori yang paling sesuai dengan jenis akun.', 'Simpan. Akun baru langsung bisa dipakai di jurnal.'],
    fungsi: 'Membuat daftar tempat pencatatan uang, misalnya kas, bank, penjualan, atau biaya. Semua transaksi dikelompokkan lewat akun-akun ini.',
  },
  {
    id: 'ledger', area: 'Pembukuan', title: 'Buku Besar (pilih akun)',
    isi: 'Pilihan akun yang mau dilihat riwayatnya.',
    cara: ['Pilih satu akun dari daftar.', 'Lihat daftar mutasi dari awal sampai akhir periode.', 'Gunakan grafik tren untuk melihat naik turunnya saldo.'],
    fungsi: 'Menampilkan semua catatan satu akun dalam satu tempat, misalnya seluruh uang masuk dan keluar dari kas. Berguna untuk mengecek kesalahan.',
  },
  {
    id: 'fiscal-period', area: 'Pembukuan', title: 'Periode buku',
    isi: 'Bulan awal tahun buku. Tahun buku adalah rentang satu tahun yang dipakai untuk laporan.',
    cara: ['Pilih bulan awal tahun buku usaha Anda.', 'Simpan. Laporan tahunan akan mengikuti periode ini.'],
    fungsi: 'Menentukan kapan satu tahun pembukuan dimulai dan berakhir. Kebanyakan usaha memilih Januari, yaitu mengikuti tahun kalender.',
  },
  {
    id: 'fiscal-opening', area: 'Pembukuan', title: 'Saldo awal',
    isi: 'Tahun mulai saldo awal dan daftar jumlah awal untuk setiap akun, misalnya kas di tangan, saldo bank, utang, dan modal.',
    cara: ['Pilih tahun mulai pembukuan.', 'Isi jumlah awal setiap akun sesuai kondisi usaha pada hari mulai.', 'Periksa pratinjau. Total Debit dan Kredit harus sama.', 'Simpan. Saldo awal hanya bisa dimasukkan sekali untuk tiap tahun.'],
    fungsi: 'Memasukkan kondisi keuangan usaha saat mulai memakai AccuPro, sehingga laporan tidak mulai dari nol.',
  },
  // Piutang & utang
  {
    id: 'open-items-new', area: 'Piutang & utang', title: 'Piutang atau utang baru',
    isi: 'Jenis (penjualan kredit atau pembelian kredit), tanggal transaksi, tanggal jatuh tempo, jumlah rupiah, akun, dan keterangan.',
    cara: ['Pilih jenisnya. Penjualan kredit berarti pelanggan belum membayar. Pembelian kredit berarti Anda belum membayar pemasok.', 'Isi tanggal transaksi dan tanggal jatuh tempo.', 'Isi jumlah rupiah dan pilih akun yang sesuai.', 'Simpan. Tagihan akan masuk ke daftar sampai dibayar.'],
    fungsi: 'Mencatat uang yang akan diterima dari orang lain (piutang) atau yang harus dibayar ke orang lain (utang), lengkap dengan batas waktunya.',
  },
  {
    id: 'open-items-pay', area: 'Piutang & utang', title: 'Bayar piutang atau utang',
    isi: 'Tanggal bayar, jumlah yang dibayar, kas atau bank tempat uang masuk atau keluar, dan keterangan.',
    cara: ['Pilih tagihan yang mau dibayar dari daftar.', 'Isi tanggal bayar dan jumlahnya. Bisa dibayar sebagian.', 'Pilih kas atau bank tempat uangnya.', 'Simpan. Sisa tagihan akan otomatis berkurang.'],
    fungsi: 'Mencatat pelunasan. Setelah dicatat, sisa tagihan dan saldo kas atau bank ikut berubah.',
  },
  // Kas & bank
  {
    id: 'banking-reconcile', area: 'Kas & bank', title: 'Cocokkan rekening koran',
    isi: 'Tanggal rekening koran dan saldo akhir yang tertera di rekening koran bank.',
    cara: ['Buka rekening koran di aplikasi bank atau buku tabungan.', 'Isi tanggalnya dan saldo akhir sesuai rekening koran.', 'Lihat perbandingannya. Jika selisih, cek transaksi yang belum tercatat.', 'Simpan hasil pencocokan.'],
    fungsi: 'Memastikan saldo di catatan sama dengan saldo di bank. Selisih biasanya berarti ada transaksi yang lupa dicatat atau salah jumlah.',
  },
  {
    id: 'banking-petty', area: 'Kas & bank', title: 'Kas kecil',
    isi: 'Jenis (dana awal, isi ulang, atau pengeluaran kas kecil), jumlah rupiah, keterangan, akun beban (untuk pengeluaran), dan sumber dana.',
    cara: ['Pilih jenisnya. Dana awal adalah uang yang disiapkan untuk kas kecil. Isi ulang adalah tambahan setelah kas kecil menipis.', 'Untuk pengeluaran, pilih akun beban, misalnya "Alat tulis".', 'Isi jumlah dan keterangan, lalu simpan.'],
    fungsi: 'Mencatat uang tunai kecil sehari-hari, seperti beli plastik atau ongkos kirim, supaya tidak tercampur dengan uang bank.',
  },
  {
    id: 'transfer', area: 'Kas & bank', title: 'Transfer antar kas dan bank',
    isi: 'Asal uang (dari), tujuan uang (ke), jumlah rupiah, tanggal, dan keterangan.',
    cara: ['Pilih kas atau bank asal.', 'Pilih kas atau bank tujuan. Harus berbeda dengan asal.', 'Isi jumlah dan tanggal, lalu simpan.'],
    fungsi: 'Mencatat pemindahan uang, misalnya setor tunai dari kas ke bank. Total uang usaha tidak berubah, hanya pindah tempat.',
  },
  // Gaji & pajak
  {
    id: 'payroll-employee', area: 'Gaji & pajak', title: 'Karyawan baru',
    isi: 'Nama karyawan, bulan mulai bekerja di tahun ini, dan bulan terakhir bekerja (kosongkan atau pilih Desember bila masih bekerja).',
    cara: ['Tulis nama lengkap karyawan.', 'Isi bulan mulai bekerja. Jika sudah bekerja sejak awal tahun, pilih Januari.', 'Isi bulan terakhir bila karyawan sudah berhenti.', 'Simpan. Nama ini akan muncul saat mencatat gaji.'],
    fungsi: 'Menyimpan data dasar karyawan supaya gaji tiap bulan bisa dicatat dengan benar, termasuk perhitungan untuk karyawan yang baru masuk atau keluar di tengah tahun.',
  },
  {
    id: 'payroll-salary', area: 'Gaji & pajak', title: 'Catat gaji',
    isi: 'Periode, karyawan, gaji pokok, tunjangan, potongan lain, iuran pensiun, pajak penghasilan karyawan (PPh 21), akun beban gaji, kas atau bank pembayaran, dan tanggal dibayar.',
    cara: ['Pilih periode bulan gaji dan nama karyawan.', 'Isi gaji pokok dan tunjangan bila ada.', 'Isi potongan. PPh 21 adalah pajak penghasilan yang dipotong dari gaji. Bila dihitung sendiri, centang kotaknya lalu isi jumlahnya.', 'Pilih kas atau bank pembayaran dan tanggalnya, lalu simpan.'],
    fungsi: 'Mencatat gaji yang dibayarkan sekaligus potongan pajaknya. Uang potongan yang belum disetor ke kantor pajak akan tercatat sebagai utang sampai dibayar.',
  },
  {
    id: 'tax-settings', area: 'Gaji & pajak', title: 'Pengaturan wajib pajak',
    isi: 'Jenis wajib pajak (saat ini orang pribadi), akun beban pajak, akun utang pajak, tahun pajak yang mau dihitung, tahun mulai terdaftar, dan omzet gabungan tahun sebelumnya bila diminta.',
    cara: ['Pilih jenis wajib pajak sesuai status usaha Anda.', 'Pilih akun beban dan akun utang pajak yang sudah ada di daftar akun.', 'Isi tahun pajak, tahun terdaftar, dan omzet gabungan tahun sebelumnya bila diminta.', 'Simpan pengaturan sebelum mencatat omzet.'],
    fungsi: 'Menyiapkan aturan pajak usaha kecil. Pengaturan ini dipakai untuk menghitung pajak dari omzet setiap bulan.',
  },
  {
    id: 'tax-monthly', area: 'Gaji & pajak', title: 'Omzet bulanan',
    isi: 'Periode bulan, omzet kotor bulan ini, dan tanggal pencatatan pajak.',
    cara: ['Pilih bulannya.', 'Isi omzet kotor bulan ini, yaitu total penjualan sebelum dikurangi biaya.', 'Lihat pratinjau pajak yang dihitung.', 'Simpan bila sudah sesuai. Periksa lagi dengan konsultan pajak bila ragu.'],
    fungsi: 'Menghitung pajak penghasilan final dari omzet bulanan, lalu mencatatnya ke jurnal. Aplikasi tidak membayar pajak dan tidak melapor ke kantor pajak.',
  },
  // Barang & aset
  {
    id: 'inventory-product', area: 'Barang & aset', title: 'Produk baru (stok)',
    isi: 'Kode barang, nama barang, cara menghitung biaya barang terjual (rata-rata atau masuk lebih dulu keluar lebih dulu), dan akun-akun terkait (persediaan, pendapatan, dan biaya barang terjual).',
    cara: ['Isi kode dan nama barang.', 'Pilih cara menghitung biaya. Rata-rata cocok untuk barang yang harganya stabil.', 'Pilih akun persediaan, pendapatan, dan biaya barang terjual.', 'Simpan. Barang bisa dipakai saat mencatat pembelian atau penjualan.'],
    fungsi: 'Membuat daftar barang dagangan dan menentukan berapa biaya setiap barang yang terjual.',
  },
  {
    id: 'inventory-move', area: 'Barang & aset', title: 'Pembelian atau penjualan barang',
    isi: 'Produk, jenis (pembelian tunai atau penjualan tunai), tanggal, jumlah unit, kas atau bank, dan akun.',
    cara: ['Pilih produk dari daftar.', 'Pilih jenis: pembelian tunai bila barang masuk dan dibayar langsung, penjualan tunai bila barang keluar dan dibayar langsung.', 'Isi jumlah unit dan tanggal.', 'Pilih kas atau bank tempat uangnya, lalu simpan.'],
    fungsi: 'Mencatat barang yang masuk atau keluar. Stok dan nilai barang ikut berubah, dan transaksi masuk ke jurnal.',
  },
  {
    id: 'asset-buy', area: 'Barang & aset', title: 'Catat pembelian aset',
    isi: 'Nama aset, tanggal beli, harga beli, nilai sisa, lama penggunaan dalam bulan, cara penyusutan, akun aset, dan kas atau bank pembayaran.',
    cara: ['Tulis nama aset, misalnya "Mesin jahit".', 'Isi tanggal dan harga beli.', 'Isi nilai sisa, yaitu perkiraan harga aset saat sudah tidak dipakai. Kosongkan bila nol.', 'Isi lama penggunaan dalam bulan, misalnya 60 untuk 5 tahun.', 'Pilih cara penyusutan lalu simpan.'],
    fungsi: 'Mencatat barang yang dipakai lama, seperti mesin atau kendaraan. Nilainya dikurangi sedikit demi sedikit setiap bulan, yang disebut penyusutan.',
  },
  {
    id: 'asset-reduce', area: 'Barang & aset', title: 'Pengurangan nilai aset (penyusutan)',
    isi: 'Aset yang dipilih, bulan pencatatan, dan akun biaya penyusutan.',
    cara: ['Pilih aset dari daftar.', 'Pilih bulan pencatatannya.', 'Simpan. Biaya penyusutan bulan itu akan tercatat.'],
    fungsi: 'Mencatat berkurangnya nilai aset setiap bulan sebagai biaya usaha, sehingga laba bulanan lebih tepat.',
  },
  // Toko & kasir
  {
    id: 'shop-product', area: 'Toko & kasir', title: 'Produk toko',
    isi: 'Nama produk, kode produk (boleh kosong, akan dibuat otomatis), kode batang (barcode, opsional), harga jual, harga beli per satuan, satuan, dan cara menghitung modal (HPP).',
    cara: ['Tulis nama produk yang dijual.', 'Isi harga jual dan harga beli per satuan.', 'Pilih satuan yang sesuai, misalnya buah atau kilogram.', 'Simpan. Produk akan muncul di kasir.'],
    fungsi: 'Membuat daftar barang yang dijual di kasir. Harga beli dipakai untuk menghitung laba.',
  },
  {
    id: 'shop-stock', area: 'Toko & kasir', title: 'Stok masuk',
    isi: 'Produk, jumlah unit yang masuk, harga beli per unit, tanggal, dan cara pembayaran (tunai atau bank).',
    cara: ['Pilih produk yang baru datang.', 'Isi jumlah unitnya dan harga beli per unit.', 'Pilih cara bayar dan tanggal, lalu simpan.'],
    fungsi: 'Menambah jumlah stok dan mencatat uang keluar untuk pembelian barang.',
  },
  {
    id: 'shop-payment', area: 'Toko & kasir', title: 'Pembayaran kasir',
    isi: 'Pelanggan (opsional), diskon total, catatan, metode bayar (tunai, bank, atau kredit), dan jumlah uang yang diterima.',
    cara: ['Tambahkan produk ke keranjang.', 'Pilih pelanggan bila perlu. Untuk kredit, pelanggan wajib dipilih.', 'Pilih metode bayar, misalnya tunai, bank, atau kredit, lalu isi jumlahnya.', 'Tekan Bayar untuk menyelesaikan transaksi.'],
    fungsi: 'Menyelesaikan transaksi penjualan di kasir. Hasil penjualan langsung tercatat dan stok ikut berkurang.',
  },
  {
    id: 'shop-shift-open', area: 'Toko & kasir', title: 'Buka shift',
    isi: 'Nama kasir dan jumlah kas awal (uang tunai yang disiapkan di laci kasir).',
    cara: ['Tulis nama kasir yang bertugas.', 'Hitung uang tunai di laci, lalu isi sebagai kas awal.', 'Simpan. Shift mulai dicatat sejak saat ini.'],
    fungsi: 'Memulai pencatatan kasir untuk satu sesi kerja. Ini membantu mengetahui siapa yang bertugas dan berapa uang di laci.',
  },
  {
    id: 'shop-cash', area: 'Toko & kasir', title: 'Kas masuk atau kas keluar',
    isi: 'Jenis (kas masuk atau kas keluar), jumlah rupiah, alasan, dan catatan (opsional).',
    cara: ['Pilih kas masuk bila ada uang tambahan ke laci. Pilih kas keluar bila uang diambil dari laci.', 'Isi jumlah dan alasan, misalnya "Setor ke bank" atau "Beli es batu".', 'Simpan.'],
    fungsi: 'Mencatat uang yang keluar atau masuk laci di luar penjualan, supaya jumlah uang di laci saat tutup shift bisa dicocokkan.',
  },
  {
    id: 'shop-shift-close', area: 'Toko & kasir', title: 'Tutup shift',
    isi: 'Kas yang dihitung (uang tunai yang ada di laci saat tutup) dan catatan (opsional).',
    cara: ['Hitung seluruh uang tunai di laci.', 'Isi jumlahnya di kolom kas dihitung.', 'Simpan untuk menutup shift.'],
    fungsi: 'Mengakhiri sesi kasir dan mencatat uang fisik yang ada di laci saat tutup, sebagai bahan pencocokan dengan catatan penjualan.',
  },
  {
    id: 'shop-customer', area: 'Toko & kasir', title: 'Pelanggan baru',
    isi: 'Nama pelanggan, telepon (opsional), dan catatan (opsional).',
    cara: ['Tulis nama pelanggan.', 'Isi telepon bila ingin menghubungi untuk pembayaran.', 'Simpan. Pelanggan bisa dipilih di kasir.'],
    fungsi: 'Menyimpan data pelanggan, terutama untuk penjualan kredit dan pencatatan utang pelanggan.',
  },
  {
    id: 'shop-settings', area: 'Toko & kasir', title: 'Pengaturan kasir dan PPN',
    isi: 'Lebar struk, tampilan umpan balik saat scan, wajib buka shift, batas diskon yang butuh PIN, status PPN, mode PPN, tarif, dan tanggal berlaku.',
    cara: ['Atur lebar struk sesuai printer. 58 mm untuk printer kecil, 80 mm untuk printer lebar.', 'Pilih apakah shift wajib dibuka sebelum jualan.', 'Untuk PPN (pajak pertambahan nilai), pilih status, mode, tarif, dan tanggal mulai berlaku.', 'Simpan aturan PPN dan pengaturan kasir.'],
    fungsi: 'Mengatur perilaku kasir dan struk. Aturan PPN menentukan apakah pajak ditambahkan ke harga atau sudah termasuk di dalamnya.',
  },
  // Data & pengaturan
  {
    id: 'business', area: 'Data & pengaturan', title: 'Identitas usaha',
    isi: 'Nama usaha, jenis usaha, alamat, telepon, NPWP (opsional), nama toko, label kasir, dan pesan di bawah struk.',
    cara: ['Isi nama usaha. Ini wajib diisi.', 'Isi alamat dan telepon bila ingin tampil di struk.', 'Isi nama toko, label kasir, dan pesan singkat di struk.', 'Simpan.'],
    fungsi: 'Data ini tampil di struk, laporan, dan dokumen usaha. Isinya bebas diubah kapan saja.',
  },
  {
    id: 'notifications', area: 'Data & pengaturan', title: 'Pengingat lokal',
    isi: 'Saklar pengingat, jam pengingat (sesuai jam HP), jumlah hari sebelum jatuh tempo, dan pengingat cadangan.',
    cara: ['Nyalakan pengingat yang diinginkan.', 'Pilih jam saat pengingat muncul.', 'Pilih berapa hari sebelum tagihan jatuh tempo ingin diingatkan.', 'Atur seberapa sering ingin membuat cadangan, lalu simpan.'],
    fungsi: 'Mengingatkan tagihan yang akan jatuh tempo dan jadwal cadangan. Pengingat hanya muncul di HP ini.',
  },
  {
    id: 'storage-restore', area: 'Data & pengaturan', title: 'Pulihkan cadangan',
    isi: 'Pilihan file cadangan AccuPro (berakhiran .apbak) yang tersimpan di HP.',
    cara: ['Pilih file cadangan (berakhiran .apbak) dari HP.', 'Periksa isi yang dipilih, lalu ikuti petunjuk di layar.', 'Sebelum memulihkan, pastikan data sekarang sudah disimpan dulu bila masih diperlukan.'],
    fungsi: 'Mengembalikan data dari file cadangan. Data yang ada sekarang akan diganti dengan isi cadangan, jadi gunakan dengan hati-hati.',
  },
  {
    id: 'security', area: 'Data & pengaturan', title: 'Kontrol kunci (PIN)',
    isi: 'Pilihan PIN untuk membuka aplikasi dan pilihan sidik jari atau wajah (bila HP mendukung).',
    cara: ['Buat PIN yang mudah Anda ingat tetapi sulit ditebak.', 'Nyalakan sidik jari atau wajah bila HP mendukung.', 'Simpan. Setelah itu aplikasi akan meminta kunci saat dibuka kembali.'],
    fungsi: 'Menjaga data usaha dari orang lain yang memegang HP Anda. Sidik jari dan wajah hanya membuka aplikasi, bukan menyetujui transaksi.',
  },
  // Kalkulator & alat
  {
    id: 'calculator', area: 'Kalkulator & alat', title: 'Kalkulator (dasar, PPN, diskon)',
    isi: 'Pilihan jenis kalkulator, nominal, tarif PPN (%), apakah nominal sudah termasuk PPN, harga awal, diskon (%), dan modal atau biaya barang (untuk menghitung untung).',
    cara: ['Pilih jenis: dasar, PPN, atau diskon.', 'Isi nominal atau harga awal.', 'Untuk PPN, isi tarifnya dan pilih apakah nominal sudah termasuk PPN.', 'Untuk diskon, isi persen potongannya. Untuk melihat untung, isi modal atau biaya barang. Hasilnya langsung terlihat.'],
    fungsi: 'Menghitung harga setelah pajak atau diskon, serta untung dari modal, tanpa perlu hitung manual.',
  },
  {
    id: 'budget', area: 'Kalkulator & alat', title: 'Anggaran',
    isi: 'Akun (misalnya biaya listrik), bulan, dan target rupiah yang ingin dibatasi.',
    cara: ['Pilih akun biaya yang mau dibatasi.', 'Pilih bulannya.', 'Isi target rupiah untuk bulan itu, lalu simpan.', 'Lihat perbandingannya di laporan anggaran.'],
    fungsi: 'Menetapkan batas pengeluaran per bulan. Laporan akan menunjukkan apakah realisasi masih di bawah target.',
  },
  {
    id: 'scan', area: 'Kalkulator & alat', title: 'Scan struk',
    isi: 'Pilihan foto struk dan catatan (opsional), seperti nominal, nama toko, atau tanggal.',
    cara: ['Pilih foto struk dari HP.', 'Lihat pratinjau foto.', 'Tulis catatan singkat bila perlu.', 'Salin nominal dan tanggalnya ke jurnal secara manual. Foto belum dibaca otomatis.'],
    fungsi: 'Membantu melihat bukti pembelian sambil mencatat transaksi. Foto hanya tampil sementara dan belum tersimpan sebagai lampiran.',
  },
  {
    id: 'costing-material', area: 'Kalkulator & alat', title: 'Bahan baru (pembagian keuntungan)',
    isi: 'Nama bahan, satuan beli, harga beli, dan berat jenis (opsional, dipakai bila mengubah berat ke volume).',
    cara: ['Tulis nama bahan, misalnya "Gula pasir".', 'Pilih satuan beli, misalnya kilogram.', 'Isi harga beli untuk satuan itu.', 'Isi berat jenis hanya bila perlu mengubah gram ke mililiter, misalnya susu sekitar 1,03.', 'Simpan. Bahan bisa dipakai di resep.'],
    fungsi: 'Menyimpan bahan dan harganya. Dari sini aplikasi menghitung modal setiap porsi produk.',
  },
  {
    id: 'costing-product', area: 'Kalkulator & alat', title: 'Produk dan resep (pembagian keuntungan)',
    isi: 'Nama produk, jumlah porsi per resep, daftar bahan dengan jumlah dan satuan resep, biaya lain per resep, cara menentukan untung (nominal atau persen), dan pembulatan harga jual.',
    cara: ['Tulis nama produk.', 'Tambahkan bahan dan jumlahnya. Satuan resep boleh berbeda dengan satuan beli selama jenisnya sama.', 'Isi biaya lain seperti kemasan atau listrik, dan jumlah porsi.', 'Pilih cara menentukan untung. Nominal berarti untung tetap, persen berarti persentase dari modal.', 'Lihat harga jual yang dihitung, lalu simpan.'],
    fungsi: 'Menghitung modal (HPP) per porsi dan harga jual yang disarankan, lengkap dengan untung dan margin. Hasilnya juga bisa dilihat ulang bila harga bahan naik.',
  },
  {
    id: 'unit-converter', area: 'Kalkulator & alat', title: 'Konversi satuan',
    isi: 'Jumlah yang mau diubah, satuan asal, satuan tujuan, berat jenis (opsional), dan pilihan harga dihitung per satuan (untuk mencari harga per satuan).',
    cara: ['Isi jumlahnya, misalnya 500.', 'Pilih satuan asal, misalnya gram.', 'Pilih satuan tujuan, misalnya kilogram.', 'Untuk mencari harga per satuan, pilih mode harga, isi harga total, lalu pilih satuan di Harga dihitung per.', 'Berat jenis hanya perlu bila mengubah berat ke volume. Contoh: 1 mililiter susu sekitar 1,03 gram.'],
    fungsi: 'Mengubah satuan berat dan volume, misalnya gram ke kilogram atau liter ke mililiter, serta menghitung harga per satuan.',
  },
  {
    id: 'idle-lock', area: 'Data & pengaturan', title: 'Kunci otomatis',
    isi: 'Satu pilihan lama diam sebelum AccuPro terkunci sendiri: jangan kunci otomatis, 1 menit, 5 menit, 15 menit, atau 30 menit.',
    cara: ['Pilih berapa lama aplikasi boleh tidak dipakai.', 'Jika ingin aplikasi tidak pernah terkunci sendiri, pilih "Jangan kunci otomatis".', 'Sentuhan layar, ketikan, dan gulir dihitung sebagai pemakaian.'],
    fungsi: 'Melindungi data pembukuan saat HP atau komputer ditinggal dalam keadaan AccuPro terbuka. Kunci otomatis hanya berlaku jika PIN sudah diaktifkan.',
  },
  {
    id: 'update-channel', area: 'Data & pengaturan', title: 'Saluran pembaruan',
    isi: 'Pilihan Stabil atau Beta, dan tombol untuk memeriksa apakah ada versi baru. Beta berisi fitur yang lebih awal dan belum selama versi stabil dipakai.',
    cara: ['Pilih Stabil jika ingin versi yang sudah teruji (disarankan).', 'Pilih Beta jika ingin mencoba fitur baru lebih awal dan siap menemui kendala.', 'Tekan "Cek pembaruan sekarang" untuk melihat versi terbaru.', 'Jika ada pembaruan, tekan "Cadangkan data lalu unduh" agar data aman sebelum memasang.'],
    fungsi: 'Menentukan versi mana yang dianggap pembaruan untuk perangkat ini. Pilihan ini tidak mengubah data pembukuan.',
  },
  {
    id: 'stock-alert', area: 'Data & pengaturan', title: 'Pengingat stok menipis',
    isi: 'Pilihan untuk mengingatkan produk yang stoknya tinggal sedikit, beserta batas jumlah stok yang dianggap menipis.',
    cara: ['Nyalakan "Pengingat stok menipis" jika ingin diingatkan.', 'Pilih batasnya. Misalnya 5 berarti produk dengan stok 5 atau kurang masuk pengingat.', 'Pengingat dijadwalkan pada jam pengingat setiap kali aplikasi dibuka.', 'Saat AccuPro terkunci, pengingat stok tidak dijadwalkan, sehingga nama produk tidak tampil di notifikasi.'],
    fungsi: 'Membantu pemilik toko mengisi ulang barang sebelum kehabisan. Pengaturan ini tidak mengubah jumlah stok.',
  },
]

export const FORM_HELP_BY_ID = Object.fromEntries(FORM_HELP.map(item => [item.id, item]))
