import { FiBriefcase, FiHardDrive, FiShield, FiCalendar, FiSliders, FiTrash2, FiDownload } from 'react-icons/fi'

/** Daftar menu Setelan. Dipakai halaman indeks dan navigasi samping. */
export const SETTINGS_GROUPS = [
  { label: 'Usaha & pembukuan', links: [
    { to: '/settings/business', icon: FiBriefcase, title: 'Profil Usaha & Toko Kasir', caption: 'Identitas bisnis, nama toko, dan informasi struk' },
    { to: '/settings/format', icon: FiSliders, title: 'Format & Mata Uang', caption: 'Simbol Rupiah, desimal, dan pemisah angka' },
    { to: '/settings/fiscal', icon: FiCalendar, title: 'Tahun Buku & Saldo Awal', caption: 'Awal tahun fiskal dan jurnal saldo awal per tahun' },
  ] },
  { label: 'Data & keamanan', links: [
    { to: '/storage', icon: FiHardDrive, title: 'Cadangkan & Pulihkan', caption: 'Simpan dan pindahkan data pembukuan' },
    { to: '/settings/security', icon: FiShield, title: 'Perangkat & keamanan', caption: 'PIN, biometrik, dan kunci otomatis' },
    { to: '/settings/update', icon: FiDownload, title: 'Pembaruan aplikasi', caption: 'Cek versi baru, saluran stabil atau beta' },
    { to: '/settings/trash', icon: FiTrash2, title: 'Sampah', caption: 'Pulihkan catatan atau hapus permanen sebelum masa simpan berakhir' },
    { to: '/settings/data', icon: FiTrash2, title: 'Kelola & Hapus Data', caption: 'Reset atau hapus data lokal dengan konfirmasi' },
  ] },
]
