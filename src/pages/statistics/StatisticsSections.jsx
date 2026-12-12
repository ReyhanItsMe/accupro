/** Bagian-bagian Statistik selain Keuangan. Setiap bagian menerima `view` dari statisticsHub dan menampilkan state-nya sendiri. */
import { Link } from 'react-router'
import { FiArrowRight } from 'react-icons/fi'
import Workspace from '../../components/layout/Workspace.jsx'
import StatStrip from '../../components/molecules/StatStrip.jsx'
import { compactRupiah, formatRupiah } from '../../utils/formatters.js'
import { formatTime } from '../shop/shopUtils.js'
import { monthLongLabel } from '../../utils/reporting.js'
import { PALETTE } from './statsPalette.js'
import { StatsSection, ChartBox, StatsChart, HBars, Meter, Timeline, Heatmap, DataTable } from './StatsBlocks.jsx'

function formatBytes(bytes = 0) {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) { value /= 1024; index += 1 }
  return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`
}

const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null)

function Panel({ title, children, className = '' }) {
  return <div className={`min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}>
    {title && <h3 className="mb-3 text-sm font-semibold text-slate-900">{title}</h3>}
    {children}
  </div>
}

function Empty({ children }) {
  return <p className="text-sm text-slate-500">{children}</p>
}

/* ---------------------------- Kasir & Toko --------------------------- */

export function ShopSection({ view, loading, onRetry, periodLabel }) {
  const s = view.shop
  const st = view.status.shop
  const empty = !s.hasReport && s.recentSales.length === 0 && s.productCount === 0
  const paymentTotal = s.paymentMix.reduce((sum, p) => sum + p.value, 0)
  return <StatsSection id="stats-kasir" title="Kasir & Toko" description={`${periodLabel} · dari laporan kasir, penjualan, dan shift`}
    status={loading ? 'loading' : st.status} error={st.error} failed={st.failed} onRetry={onRetry} empty={empty}
    emptyText="Belum ada transaksi kasir, produk, atau shift yang tercatat.">
    <StatStrip items={[
      { label: 'Pendapatan bersih', value: formatRupiah(s.revenue), detail: `${s.salesCount} transaksi` },
      { label: 'Laba kotor', value: formatRupiah(s.grossProfit), detail: `HPP ${formatRupiah(s.cogs)}` },
      { label: 'Penjualan kotor', value: formatRupiah(s.gross), detail: `Diskon ${formatRupiah(s.discount)}` },
      { label: 'Dibatalkan', value: s.voidCount, detail: `Retur ${s.returnCount} · ${formatRupiah(s.refundTotal)}` },
      { label: 'Penjualan kredit', value: formatRupiah(s.creditSales), detail: 'masuk piutang' },
      { label: 'PPN keluaran', value: formatRupiah(s.tax), detail: 'dari transaksi periode ini' },
    ]} />
    <Workspace aside={<>
      <Panel title="Stok perlu perhatian">
        {s.outOfStock.length === 0 && s.lowStock.length === 0 && <Empty>Semua produk yang dilacak stoknya aman.</Empty>}
        <ul className="space-y-2 text-sm">
          {s.outOfStock.map(p => <li key={`out-${p.name}`} className="flex items-center justify-between gap-2"><span className="min-w-0 truncate">{p.name}</span><span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">Habis</span></li>)}
          {s.lowStock.map(p => <li key={`low-${p.name}`} className="flex items-center justify-between gap-2"><span className="min-w-0 truncate">{p.name}</span><span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">Sisa {p.stock}</span></li>)}
        </ul>
        <Link to="/shop/produk" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline">Kelola produk <FiArrowRight aria-hidden /></Link>
      </Panel>
      <Panel title="Pelanggan">
        <p className="text-2xl font-bold tabular-nums text-slate-900">{s.customerCount}</p>
        <p className="text-xs text-slate-500">{s.activeCustomers} aktif · {s.productCount} produk aktif</p>
        <Link to="/shop/pelanggan" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline">Buka pelanggan <FiArrowRight aria-hidden /></Link>
      </Panel>
    </>}>
      <div className="grid gap-3 md:grid-cols-2">
        <Panel title="Metode pembayaran">
          {s.paymentMix.length === 0 ? <Empty>Belum ada pembayaran pada periode ini.</Empty> : <ChartBox height={200}>
            <StatsChart kind="donut" data={s.paymentMix} height={200} centerLabel="Total" centerValue={compactRupiah(paymentTotal)} />
          </ChartBox>}
        </Panel>
        <Panel title="Selisih kas per shift">
          {s.shifts.closedCount === 0 ? <Empty>Belum ada shift yang ditutup pada periode ini.</Empty> : <>
            <ChartBox height={170}>
              <StatsChart kind="bars" data={s.shifts.series.map(x => ({ label: x.label, value: x.difference }))} series={[{ label: 'Selisih kas' }]} signColors height={170} />
            </ChartBox>
            <p className="mt-2 text-xs text-slate-500">{s.shifts.closedCount} shift · kurang {s.shifts.shortage} · lebih {s.shifts.over} · net {formatRupiah(s.shifts.net)}</p>
          </>}
        </Panel>
      </div>
      <Panel title="Produk terlaris" className="mt-3">
        {s.topProducts.length === 0 ? <Empty>Belum ada penjualan produk pada periode ini.</Empty> : <HBars items={s.topProducts.map(p => ({ label: p.label, value: p.value, sub: 'unit terjual' }))} format={v => `${v} unit`} tone="bg-emerald-500" />}
      </Panel>
      <Panel title="Transaksi terbaru" className="mt-3">
        {s.recentSales.length === 0 ? <Empty>Belum ada transaksi kasir.</Empty> : <DataTable caption="Transaksi kasir terbaru" columns={[
          { key: 'number', label: 'Nomor', strong: true },
          { key: 'when', label: 'Waktu' },
          { key: 'total', label: 'Total', right: true },
          { key: 'status', label: 'Status' },
        ]} rows={s.recentSales.map(sale => ({
          id: sale.id,
          number: <span className="font-mono text-xs">{sale.number}</span>,
          when: formatTime(sale.at),
          total: formatRupiah(sale.total),
          status: <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${sale.status === 'VOID' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>{sale.status === 'VOID' ? 'Dibatalkan' : 'Selesai'}</span>,
        }))} />}
      </Panel>
    </Workspace>
  </StatsSection>
}

/* ---------------------------- Stok & Aset ---------------------------- */

export function StockSection({ view, loading, onRetry, periodLabel }) {
  const inv = view.inventory
  const st = view.status.stock
  const empty = inv.itemCount === 0 && inv.assetCount === 0
  return <StatsSection id="stats-stok" title="Stok & Aset" description={`Posisi saat ini · ${periodLabel === 'Seluruh periode' ? 'seluruh periode' : periodLabel}`}
    status={loading ? 'loading' : st.status} error={st.error} failed={st.failed} onRetry={onRetry} empty={empty}
    emptyText="Belum ada barang persediaan atau aset tetap.">
    <StatStrip items={[
      { label: 'Nilai persediaan', value: formatRupiah(inv.value), detail: `${inv.itemCount} barang` },
      { label: 'Barang habis', value: inv.outCount, detail: 'stok nol atau kurang' },
      { label: 'Biaya aset', value: formatRupiah(inv.assetCost), detail: `${inv.assetCount} aset` },
      { label: 'Nilai buku', value: formatRupiah(inv.assetNetBook), detail: `Akumulasi ${formatRupiah(inv.assetAccumulated)}` },
      { label: 'Sudah habis disusutkan', value: inv.fullyDepreciated, detail: 'aset' },
    ]} />
    <Workspace aside={<Panel title="Aset per kategori">
      {inv.assetCategories.length === 0 ? <Empty>Belum ada aset tetap.</Empty> : <HBars items={inv.assetCategories.map(c => ({ label: c.label, value: c.value }))} tone="bg-violet-500" />}
      <Link to="/assets" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline">Kelola aset <FiArrowRight aria-hidden /></Link>
    </Panel>}>
      <Panel title="Persediaan terbesar">
        {inv.topItems.length === 0 ? <Empty>Belum ada barang persediaan.</Empty> : <HBars items={inv.topItems.map(i => ({ label: i.label, value: i.value, sub: `${i.quantity} unit${i.sku ? ` · ${i.sku}` : ''}` }))} tone="bg-blue-500" />}
        <Link to="/inventory" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline">Buka persediaan <FiArrowRight aria-hidden /></Link>
      </Panel>
      <Panel title="Penyusutan aset" className="mt-3">
        {inv.assetList.length === 0 ? <Empty>Belum ada aset tetap.</Empty> : <DataTable caption="Penyusutan aset tetap" columns={[
          { key: 'name', label: 'Aset', strong: true },
          { key: 'cost', label: 'Biaya', right: true },
          { key: 'progress', label: 'Tersusut' },
        ]} rows={inv.assetList.map(a => ({
          id: a.id,
          name: <span className="block max-w-[14rem] truncate">{a.name}</span>,
          cost: formatRupiah(a.cost),
          progress: <div className="min-w-[8rem]"><Meter value={a.pct} tone="bg-violet-500" label={a.code || 'Akumulasi'} /></div>,
        }))} />}
      </Panel>
    </Workspace>
  </StatsSection>
}

/* ---------------------------- SDM & Pajak ---------------------------- */

export function PayrollSection({ view, loading, onRetry, periodLabel }) {
  const p = view.payroll
  const u = view.umkm
  const st = view.status.payroll
  const empty = p.series.length === 0 && p.employeeCount === 0 && !(u && u.series.length)
  const usage = u?.usagePct ?? 0
  return <StatsSection id="stats-sdm" title="SDM & Pajak" description={`${periodLabel} · gaji dan omzet pajak final`}
    status={loading ? 'loading' : st.status} error={st.error} failed={st.failed} onRetry={onRetry} empty={empty}
    emptyText="Belum ada karyawan, riwayat gaji, atau omzet UMKM.">
    <StatStrip items={[
      { label: 'Karyawan aktif', value: p.activeCount, detail: `${p.employeeCount} terdaftar` },
      { label: 'Gaji bersih bulan terakhir', value: formatRupiah(p.latestNet), detail: p.latestMonth ? monthLabel(p.latestMonth) : 'Belum ada gaji' },
      { label: 'PPh bulan terakhir', value: formatRupiah(p.latestPph), detail: `${p.latestPaid} orang dibayar` },
      { label: 'Gaji bersih tahun ini', value: formatRupiah(p.yearNet), detail: p.latestMonth ? p.latestMonth.slice(0, 4) : '' },
      ...(u ? [{ label: `Omzet ${u.year ?? 'tahun ini'}`, value: formatRupiah(u.turnover), detail: `PPh final ${formatRupiah(u.tax)}` }] : []),
    ]} />
    <Workspace aside={<>
      <Panel title={u ? `Batas omzet ${u.year ?? ''}` : 'Batas omzet'}>
        {u ? <div className="space-y-3">
          <Meter value={Math.min(100, usage)} tone={usage >= 100 ? 'bg-red-500' : usage >= 80 ? 'bg-amber-500' : 'bg-emerald-500'} label="Terpakai" />
          <p className="text-xs text-slate-500">Dari {formatRupiah(u.limit)} batas tahunan{usage > 100 ? ` · melewati ${Math.round(usage - 100)}%` : ''}.</p>
          <Link to="/tax" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline">Buka pajak <FiArrowRight aria-hidden /></Link>
        </div> : <Empty>Belum ada riwayat omzet UMKM.</Empty>}
      </Panel>
    </>}>
      <Panel title="Gaji bersih dan PPh (6 bulan terakhir)">
        {p.series.length === 0 ? <Empty>Belum ada riwayat gaji pada periode ini.</Empty> : <ChartBox height={220}>
          <StatsChart kind="area" data={p.series} series={[{ key: 'net', label: 'Gaji bersih', color: '#2563eb' }, { key: 'pph', label: 'PPh', color: '#f59e0b' }]} height={220} />
        </ChartBox>}
      </Panel>
      {u && <Panel title="Omzet bulanan (12 bulan terakhir)" className="mt-3">
        {u.series.length === 0 ? <Empty>Belum ada omzet yang dicatat.</Empty> : <ChartBox height={200}>
          <StatsChart kind="bars" data={u.series.map(x => ({ label: x.label, value: x.turnover }))} series={[{ label: 'Omzet', color: '#0ea5e9' }]} height={200} />
        </ChartBox>}
      </Panel>}
    </Workspace>
  </StatsSection>
}

const monthLabel = key => monthLongLabel(key)

/* ---------------------- Piutang, Utang & Bank ----------------------- */

const AGING_TONE = ['bg-emerald-500', 'bg-amber-500', 'bg-orange-500', 'bg-rose-500']

export function ReceivablesSection({ view, loading, onRetry }) {
  const r = view.receivables
  const b = view.bank
  const st = view.status.receivables
  const overdue = x => x.buckets.slice(1).reduce((sum, bucket) => sum + bucket.count, 0)
  const empty = r.ar.count === 0 && r.ap.count === 0 && !b
  return <StatsSection id="stats-piutang" title="Piutang, Utang & Bank" description={r.linked ? 'Terhubung ke daftar piutang dan utang aplikasi' : 'Catatan lokal. Belum terhubung ke aplikasi'}
    status={loading ? 'loading' : st.status} error={st.error} failed={st.failed} onRetry={onRetry} empty={empty}
    emptyText="Belum ada piutang, utang, atau rekonsiliasi bank.">
    <StatStrip items={[
      { label: 'Piutang belum lunas', value: formatRupiah(r.ar.total), detail: `${r.ar.count} tagihan · ${overdue(r.ar)} lewat tempo` },
      { label: 'Utang belum lunas', value: formatRupiah(r.ap.total), detail: `${r.ap.count} tagihan · ${overdue(r.ap)} lewat tempo` },
      { label: 'Saldo koran bank', value: b?.latest ? formatRupiah(b.latest.statement) : '-', detail: b?.latest ? `per ${b.latest.asOf}` : 'belum ada rekonsiliasi' },
      { label: 'Selisih rekonsiliasi', value: b?.latest ? formatRupiah(b.latest.difference) : '-', detail: b?.latest ? (b.latest.difference === 0 ? 'seimbang' : 'perlu dicek') : '' },
    ]} />
    <Workspace aside={<>
      <Panel title="Rincian per akun">
        <ul className="space-y-2">
          {(view.core.administrative ?? []).map(row => <li key={row.key}>
            <Link to={row.to} className="group flex min-w-0 items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 transition-colors hover:bg-slate-50">
              <span className="min-w-0"><strong className="block truncate text-sm">{row.label}</strong><span className="block truncate text-xs text-slate-500">{row.openCount} dari {row.count} belum lunas{row.overdue ? ` · ${row.overdue} terlambat` : ''}</span></span>
              <span className="shrink-0 text-xs font-semibold tabular-nums text-blue-700">{formatRupiah(row.outstanding)}</span>
            </Link>
          </li>)}
        </ul>
      </Panel>
      <Panel title="Bank & kas kecil">
        {!b ? <Empty>Data bank belum termuat.</Empty> : <>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-xs text-slate-500">Saldo buku</dt><dd className="font-semibold tabular-nums">{b.latest ? formatRupiah(b.latest.book) : '-'}</dd></div>
            <div><dt className="text-xs text-slate-500">Tercocokkan</dt><dd className="font-semibold tabular-nums">{b.latest ? formatRupiah(b.latest.cleared) : '-'}</dd></div>
            <div><dt className="text-xs text-slate-500">Rekonsiliasi</dt><dd className="font-semibold tabular-nums">{b.reconciliationCount}×</dd></div>
            <div><dt className="text-xs text-slate-500">Kas kecil</dt><dd className="font-semibold tabular-nums">{b.pettyCount} kejadian</dd></div>
          </dl>
          {b.recentEvents.length > 0 && <ul className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
            {b.recentEvents.map((e, i) => <li key={`${e.date}-${i}`} className="flex justify-between gap-2"><span className="min-w-0 truncate">{e.description || e.kind}</span><span className="shrink-0 text-slate-400">{e.date}</span></li>)}
          </ul>}
          <Link to="/banking" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline">Buka bank <FiArrowRight aria-hidden /></Link>
        </>}
      </Panel>
    </>}>
      <div className="grid gap-3 md:grid-cols-2">
        <Panel title="Umur piutang">
          {r.ar.count === 0 ? <Empty>Tidak ada piutang yang belum lunas.</Empty> : <HBars items={r.ar.buckets.map((x, i) => ({ label: x.label, value: x.value, sub: `${x.count} tagihan`, tone: AGING_TONE[i] }))} />}
        </Panel>
        <Panel title="Umur utang">
          {r.ap.count === 0 ? <Empty>Tidak ada utang yang belum lunas.</Empty> : <HBars items={r.ap.buckets.map((x, i) => ({ label: x.label, value: x.value, sub: `${x.count} tagihan`, tone: AGING_TONE[i] }))} />}
        </Panel>
      </div>
    </Workspace>
  </StatsSection>
}

/* ----------------------------- Anggaran ----------------------------- */

export function BudgetSection({ view, loading, onRetry }) {
  const bg = view.budget
  const st = view.status.budget
  const empty = !bg || bg.count === 0
  return <StatsSection id="stats-anggaran" title="Anggaran & Rasio" description={`Bulan ${view.month} · realisasi dibanding target`}
    status={loading ? 'loading' : st.status} error={st.error} failed={st.failed} onRetry={onRetry} empty={empty}
    emptyText="Belum ada anggaran yang ditetapkan untuk bulan ini. Atur di menu Anggaran.">
    {bg && <StatStrip items={[
      { label: 'Total anggaran', value: formatRupiah(bg.budget), detail: `${bg.count} akun dipantau` },
      { label: 'Realisasi', value: formatRupiah(bg.actual), detail: pct(bg.actual, bg.budget) !== null ? `${pct(bg.actual, bg.budget)}% dari target` : '' },
      { label: 'Sisa anggaran', value: formatRupiah(bg.budget - bg.actual), detail: bg.budget - bg.actual < 0 ? 'sudah lewat target' : 'masih tersisa' },
      { label: 'Akun melewati target', value: bg.overCount, detail: 'realisasi di atas anggaran' },
    ]} />}
    <Workspace sideFirst aside={bg?.ratios ? <Panel title={`Rasio sederhana · ${view.month}`}>
      <div className="space-y-4">
        <Meter value={clampPct(bg.ratios.debtToAssets)} tone="bg-amber-500" label="Utang terhadap aset" />
        <Meter value={clampPct(bg.ratios.netMargin)} tone="bg-emerald-500" label="Margin laba bersih" />
        <Meter value={clampPct(bg.ratios.returnOnAssets)} tone="bg-blue-500" label="Return on assets" />
      </div>
      <Link to="/reports/budget" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline">Buka anggaran <FiArrowRight aria-hidden /></Link>
    </Panel> : null}>
      {bg && <Panel title="Akun dengan selisih terbesar">
        <DataTable caption="Realisasi dibanding anggaran" columns={[
          { key: 'label', label: 'Akun', strong: true },
          { key: 'budget', label: 'Target', right: true },
          { key: 'actual', label: 'Realisasi', right: true },
          { key: 'use', label: 'Pemakaian' },
        ]} rows={bg.items.map(item => {
          const use = pct(item.actual, item.budget)
          return {
            id: item.label,
            label: <span className="block max-w-[14rem] truncate">{item.label}</span>,
            budget: formatRupiah(item.budget),
            actual: formatRupiah(item.actual),
            use: use === null ? <span className="text-xs text-slate-400">tanpa target</span> : <div className="min-w-[8rem]"><Meter value={Math.min(100, use)} tone={use > 100 ? 'bg-red-500' : use >= 80 ? 'bg-amber-500' : 'bg-emerald-500'} label={`${use}%`} /></div>,
          }
        })} />
      </Panel>}
    </Workspace>
  </StatsSection>
}

function clampPct(value) {
  return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0
}

/* ------------------------- Aktivitas & Riwayat ---------------------- */

export function ActivitySection({ view, loading, onRetry, periodLabel }) {
  const st = view.status.activity
  const empty = view.timeline.length === 0
  return <StatsSection id="stats-riwayat" title="Aktivitas & Riwayat" description={`${periodLabel} · jurnal, kasir, shift, gaji, dan kas kecil`}
    status={loading ? 'loading' : st.status} error={st.error} failed={st.failed} onRetry={onRetry} empty={empty}
    emptyText="Belum ada aktivitas yang tercatat pada periode ini.">
    <Workspace aside={<>
      <Panel title="Aktivitas jurnal · 12 minggu">
        <Heatmap cells={view.calendar.cells} busiest={view.calendar.busiest} />
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-xs text-slate-500">Hari aktif</dt><dd className="font-semibold tabular-nums">{view.calendar.activeDays} dari 84</dd></div>
          <div><dt className="text-xs text-slate-500">Hari tersibuk</dt><dd className="font-semibold tabular-nums">{view.calendar.busiest} jurnal</dd></div>
          <div><dt className="text-xs text-slate-500">Jurnal periode</dt><dd className="font-semibold tabular-nums">{view.core.periodCount}</dd></div>
          <div><dt className="text-xs text-slate-500">Seluruh jurnal</dt><dd className="font-semibold tabular-nums">{view.core.journalCount}</dd></div>
        </dl>
        <Link to="/calendar" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline">Buka kalender <FiArrowRight aria-hidden /></Link>
      </Panel>
    </>}>
      <Panel title="Kejadian terbaru">
        <Timeline items={view.timeline} />
      </Panel>
    </Workspace>
  </StatsSection>
}

/* -------------------------- Kategori & Produksi --------------------- */

export function CategorySection({ view, loading, onRetry, periodLabel }) {
  const c = view.costing
  const st = view.status.categories
  const cats = view.categories
  const empty = cats.length === 0 && (!c || c.productCount === 0)
  const total = cats.reduce((sum, x) => sum + x.value, 0)
  return <StatsSection id="stats-kategori" title="Kategori & Biaya Produksi" description={`${periodLabel} · komposisi jurnal menurut jenis akun`}
    status={loading ? 'loading' : st.status} error={st.error} failed={st.failed} onRetry={onRetry} empty={empty}
    emptyText="Belum ada jurnal atau resep pembagian keuntungan.">
    <Workspace aside={c ? <Panel title="Pembagian keuntungan">
      <dl className="grid grid-cols-3 gap-3 text-sm">
        <div><dt className="text-xs text-slate-500">Produk</dt><dd className="font-semibold tabular-nums">{c.productCount}</dd></div>
        <div><dt className="text-xs text-slate-500">Bahan</dt><dd className="font-semibold tabular-nums">{c.ingredientCount}</dd></div>
        <div><dt className="text-xs text-slate-500">Rata margin</dt><dd className="font-semibold tabular-nums">{c.avgMargin === null ? '-' : `${c.avgMargin}%`}</dd></div>
      </dl>
      {c.items.length > 0 && <div className="mt-4"><DataTable caption="Margin per produk" columns={[
        { key: 'label', label: 'Produk', strong: true },
        { key: 'hpp', label: 'HPP', right: true },
        { key: 'price', label: 'Harga', right: true },
        { key: 'margin', label: 'Margin', right: true },
      ]} rows={c.items.map(item => ({ id: item.label, label: <span className="block max-w-[10rem] truncate">{item.label}</span>, hpp: formatRupiah(item.hpp), price: formatRupiah(item.price), margin: `${item.marginPct}%` }))} /></div>}
      <Link to="/tools/pembagian-keuntungan" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline">Buka pembagian keuntungan <FiArrowRight aria-hidden /></Link>
    </Panel> : null}>
      <Panel title="Komposisi jurnal menurut jenis akun">
        {cats.length === 0 ? <Empty>Belum ada baris jurnal pada periode ini.</Empty> : <>
          <ChartBox height={220}>
            <StatsChart kind="donut" data={cats} height={220} centerLabel="Total baris" centerValue={compactRupiah(total)} />
          </ChartBox>
          <ul className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
            {cats.map((x, i) => <li key={x.label} className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} aria-hidden /><span className="truncate">{x.label}</span></span>
              <span className="shrink-0 tabular-nums text-slate-600">{total > 0 ? `${Math.round((x.value / total) * 100)}%` : '-'}</span>
            </li>)}
          </ul>
        </>}
      </Panel>
    </Workspace>
  </StatsSection>
}

/* ------------------------------ Sistem ------------------------------ */

export function SystemSection({ view, loading, onRetry }) {
  const st = view.status.system
  const t = view.trash
  const sto = view.storage
  const eq = view.equity
  const rem = view.reminder
  const empty = !t && !sto && !eq && !rem
  return <StatsSection id="stats-sistem" title="Sistem & Data" description="Kondisi penyimpanan, cadangan, dan pengingat"
    status={loading ? 'loading' : st.status} error={st.error} failed={st.failed} onRetry={onRetry} empty={empty}
    emptyText="Data sistem belum tersedia.">
    <StatStrip items={[
      { label: 'Ukuran database', value: formatBytes(sto?.bytes), detail: `${sto?.backupCount ?? 0} cadangan` },
      { label: 'Tempat sampah', value: t?.count ?? '-', detail: t ? `disimpan ${t.retentionDays} hari` : '' },
      { label: 'Perubahan modal', value: eq?.count ?? '-', detail: eq ? formatRupiah(eq.total) : '' },
      { label: 'Pengingat lokal', value: rem ? (rem.enabled ? 'Aktif' : 'Mati') : '-', detail: rem?.backupReminders ? 'cadangan diingatkan' : 'cadangan tidak diingatkan' },
    ]} />
    {eq && eq.recent.length > 0 && <div className="mt-3">
      <Panel title="Perubahan modal terbaru">
        <ul className="space-y-2 text-sm">
          {eq.recent.map((m, i) => <li key={`${m.date}-${i}`} className="flex justify-between gap-3"><span className="min-w-0 truncate">{m.description || 'Perubahan modal'} <span className="text-xs text-slate-400">· {m.date}</span></span><span className="shrink-0 tabular-nums font-semibold">{formatRupiah(m.amount)}</span></li>)}
        </ul>
        <Link to="/reports/equity-changes" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline">Buka perubahan modal <FiArrowRight aria-hidden /></Link>
      </Panel>
    </div>}
    {t && t.count > 0 && <p className="mt-3 rounded-xl bg-blue-50 p-3 text-xs text-blue-900">Item di tempat sampah{t.nextPurge ? ` akan dihapus permanen mulai ${t.nextPurge.slice(0, 10)}` : ''}. <Link to="/settings/trash" className="font-semibold underline">Tinjau</Link>.</p>}
  </StatsSection>
}
