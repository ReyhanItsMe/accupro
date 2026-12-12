/**
 * Tata letak dua bagian: isi utama dan ringkasan (aside).
 * Di layar lebar (xl ke atas) ringkasan ada di kanan dan ikut bergerak saat halaman digulir.
 * Di layar kecil keduanya menumpuk. `sideFirst` menaruh ringkasan di atas isi utama.
 */
export default function Workspace({ children, aside, sideFirst = false }) {
  return <div data-workspace className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
    <div className="min-w-0 space-y-4">{children}</div>
    {aside && <aside className={`min-w-0 space-y-4 xl:sticky xl:top-24 xl:max-h-[calc(100vh_-_7rem)] xl:overflow-y-auto xl:order-none ${sideFirst ? 'order-first' : ''}`}>{aside}</aside>}
  </div>
}
