/** Profil bisnis dan metadata toko kasir disimpan lokal, tidak dikirim ke server. */
import { useState } from 'react'
import { Link } from 'react-router'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import Button from '../../components/atoms/Button.jsx'
import Switch from '../../components/atoms/Switch.jsx'
import SettingsHeader from '../../components/molecules/SettingsHeader.jsx'
import { useSettings } from '../../hooks/useSettings.js'
import { updateSettings } from '../../services/settingsService.js'
import { showToast } from '../../hooks/useToast.js'
import FormHelp from '../../components/molecules/FormHelp.jsx'

export default function BusinessPage() {
  const settings = useSettings()
  const [form, setForm] = useState(() => ({ ...settings.business }))
  const [error, setError] = useState('')
  const set = (key, value) => setForm(prev => ({ ...prev, [key]: value }))
  function save(event) {
    event.preventDefault()
    if (!form.name.trim()) { setError('Nama usaha wajib diisi.'); return }
    try {
      updateSettings({ business: Object.fromEntries(Object.entries(form).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])) })
      setError(''); showToast('Profil usaha tersimpan di perangkat')
    } catch { setError('Gagal menyimpan profil. Periksa ruang penyimpanan perangkat.') }
  }
  return <div className="space-y-4">
    <SettingsHeader dataTour="business-page" title="Profil Usaha" subtitle="Identitas usaha dan informasi toko kasir." />
    <form onSubmit={save} noValidate className="space-y-5">
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold">Identitas usaha</h2><FormHelp id="business" />
        <Input id="business-name" label="Nama usaha *" value={form.name} onChange={e => set('name', e.target.value)} maxLength={80} placeholder="Mis. Toko Maju Bersama" />
        <Select id="business-kind" label="Jenis usaha" value={form.kind} onChange={e => set('kind', e.target.value)}><option value="usaha">Usaha umum</option><option value="dagang">Toko / dagang</option><option value="jasa">Jasa</option><option value="lainnya">Lainnya</option></Select>
        <Select id="business-taxpayer-type" label="Jenis wajib pajak (tersedia: orang pribadi)" value="orang pribadi" disabled><option value="orang pribadi">Orang pribadi</option></Select><p className="text-sm">Atur jenis wajib pajak dan tahun pajak di menu <Link to="/tax" className="text-blue-700 underline">PPh Final UMKM</Link>. Nama dan alamat usaha di halaman ini hanya untuk profil, tidak mengubah hitungan pajak.</p>
        <Input id="business-address" label="Alamat" value={form.address} onChange={e => set('address', e.target.value)} maxLength={180} placeholder="Alamat bisnis" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Input id="business-phone" label="Telepon" type="tel" value={form.phone} onChange={e => set('phone', e.target.value)} maxLength={30} />
          <Input id="business-tax" label="NPWP (opsional)" value={form.taxId} onChange={e => set('taxId', e.target.value)} maxLength={32} />
        </div>
      </section>
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div><h2 className="text-sm font-semibold">Toko & Kasir</h2><p className="text-xs text-slate-500">Aktifkan mode untuk menampilkan menu Toko/Kasir. Status transaksi kasir: Coming Soon; transaksi belum tersedia.</p></div>
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50/70 p-3 transition-colors hover:bg-blue-100/70"><span><strong className="block text-sm">Menu Toko</strong><span className="text-xs text-slate-600">Tampilkan menu Toko (kasir, produk, riwayat, shift, pelanggan, laporan, pengaturan) di sidebar</span></span><Switch label="Menu Toko" checked={form.cashierMode === true} onChange={e => set('cashierMode', e.target.checked)} /></label>
        <Input id="shop-name" label="Nama toko" value={form.shopName} onChange={e => set('shopName', e.target.value)} maxLength={80} placeholder="Gunakan nama usaha jika kosong" />
        <Input id="cashier-label" label="Label kasir" value={form.cashierLabel} onChange={e => set('cashierLabel', e.target.value)} maxLength={40} placeholder="Mis. Kasir Utama" />
        <Input id="receipt-footer" label="Pesan pada struk" value={form.receiptFooter} onChange={e => set('receiptFooter', e.target.value)} maxLength={140} placeholder="Terima kasih sudah berbelanja" />
      </section>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <Button type="submit">Simpan Profil Usaha</Button>
    </form>
  </div>
}
