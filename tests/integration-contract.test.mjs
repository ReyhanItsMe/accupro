import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = path => readFile(new URL(path, import.meta.url), 'utf8')

test('invoice and bills use the same SQLite open-item ledger as receivable and payable', async () => {
  const [app, page, archive] = await Promise.all([
    read('../src/App.jsx'),
    read('../src/pages/tools/OpenItemsPage.jsx'),
    read('../src/pages/tools/RecordsPage.jsx'),
  ])
  assert.match(app, /path="invoice" element=\{<OpenItemsPage kind="AR" mode="invoice" \/>\}/)
  assert.match(app, /path="bills" element=\{<OpenItemsPage kind="AP" mode="bill" \/>\}/)
  assert.match(app, /path="receivable" element=\{<OpenItemsPage kind="AR" mode="receivable" \/>\}/)
  assert.match(app, /path="payable" element=\{<OpenItemsPage kind="AP" mode="payable" \/>\}/)
  assert.match(app, /path="tools\/legacy\/invoice" element=\{<RecordsPage kind="invoice" archive \/>\}/)
  assert.match(archive, /Arsip catatan lama/)
  assert.match(archive, /tidak dipindahkan otomatis/)
  assert.doesNotMatch(archive, /function submit|function update|localStorage\.setItem/)
  assert.match(page, /callBackend\('create_open_item'/)
  assert.match(page, /callBackend\('pay_open_item'/)
  assert.match(page, /Simpan \{page\.item\.toLowerCase\(\)\}/)
})

test('statistics and reminders read the same Go SQLite AR/AP subledger', async () => {
  const [stats, hub, reminders, service] = await Promise.all([
    read('../src/pages/statistics/StatisticsPage.jsx'),
    read('../src/services/statisticsHub.js'),
    read('../src/pages/tools/NotificationsPage.jsx'),
    read('../src/services/statisticsService.js'),
  ])
  // Statistik memuat AR/AP lewat statisticsHub; halaman menyambungkannya ke callBackend.
  assert.match(stats, /call: \(command, args\) => callBackend\(command, args\)/)
  for (const source of [hub, reminders]) {
    assert.match(source, /'get_open_items'/)
    assert.match(source, /kind: 'AR'/)
    assert.match(source, /kind: 'AP'/)
  }
  assert.match(service, /linkedOpenItems\.AR/)
  assert.match(service, /linkedOpenItems\.AP/)
})

test('fiscal opening balances preview and post once to SQLite; guidance is not shown as a warning banner', async () => {
  const [page, payroll, tax, storage, service, handlers] = await Promise.all([
    read('../src/pages/settings/FiscalPage.jsx'),
    read('../src/pages/tools/PayrollPage.jsx'),
    read('../src/pages/tools/TaxPage.jsx'),
    read('../src/pages/settings/StoragePage.jsx'),
    read('../backend-go/internal/services/fiscal.go'),
    read('../backend-go/internal/handlers/handlers.go'),
  ])
  for (const command of ['get_opening_balance', 'save_opening_balance_draft', 'preview_opening_balance', 'post_opening_balance']) {
    assert.ok(page.includes(`callBackend('${command}'`))
    assert.ok(handlers.includes(`case "${command}"`))
  }
  assert.ok(service.includes('fiscal.opening.posted.'))
  assert.ok(service.includes('pendapatan dan beban tidak dapat menjadi saldo awal'))
  assert.ok(service.includes('"locked": locked'))
  assert.ok(page.includes('config.locked') && page.includes('fiscalLocked'))
  assert.ok(page.includes('role="note"'))
  assert.ok(payroll.includes('<details') && payroll.includes('role="note"'))
  assert.ok(tax.includes('<details') && tax.includes('role="note"'))
  assert.ok(tax.includes('Pembayaran pajak dan pelaporan ke DJP belum tersedia.'))
  assert.ok(storage.includes('Pilih jenis cadangan'))
  assert.ok(storage.includes('Tidak berisi jurnal pembukuan utama'))
  assert.ok(storage.includes('Pindahkan pembukuan ke HP lain'))
  assert.ok(!storage.includes('Penting: backup/restore JSON'))
})

test('payroll automatic supports year-scoped profiles, part-year employment, and booked refunds', async () => {
  const [page, taxService, payrollService, handlers, schema, backup] = await Promise.all([
    read('../src/pages/tools/PayrollPage.jsx'),
    read('../backend-go/internal/services/tax.go'),
    read('../backend-go/internal/services/payroll.go'),
    read('../backend-go/internal/handlers/handlers.go'),
    read('../backend-go/internal/db/schema.go'),
    read('../backend-go/internal/services/backup.go'),
  ])
  assert.ok(page.includes('start_month: Number(employmentStart)'))
  assert.ok(page.includes('tax_subject_full_year: taxSubjectFullYear'))
  assert.ok(page.includes('payroll-tax-subject-full-year'))
  assert.ok(page.includes('refund_account_id: refundAccount'))
  assert.ok(page.includes('Penghasilan dari pemberi kerja lain'))
  assert.ok(taxService.includes('employee_tax_year_profiles'))
  assert.ok(taxService.includes('expected := monthNumber - startMonth'))
  assert.ok(taxService.includes('result.Tax = result.AnnualTax - priorTax'))
  assert.ok(taxService.includes('if !taxSubjectFullYear'))
  assert.ok(payrollService.includes('tax < 0'))
  assert.ok(payrollService.includes('payroll_tax_adjustments'))
  assert.ok(handlers.includes('p.RefundID'))
  assert.ok(schema.includes('PRAGMA user_version=14'))
  assert.ok(backup.includes('accupro-v25-financial-snapshot'))
  assert.ok(backup.includes('accupro-v24-financial-snapshot'))
  assert.ok(backup.includes('accupro-v23-financial-snapshot'))
})

test('2026 tax guidance separates ordinary refund duties, DTP exceptions, and PP 20 eligibility aggregation', async () => {
  const [payroll, tax, help, release] = await Promise.all([
    read('../src/pages/tools/PayrollPage.jsx'),
    read('../src/pages/tools/TaxPage.jsx'),
    read('../src/pages/help/HelpPage.jsx'),
    read('../docs/RELEASE_STATUS_0.25.0.md'),
  ])
  assert.match(payroll, /paling lambat akhir bulan berikutnya setelah masa pajak terakhir/)
  assert.match(payroll, /kelebihan DTP tidak dikembalikan kepada pegawai/)
  assert.match(payroll, /PMK 6\/2026 adalah skema khusus peserta magang/)
  assert.match(tax, /PP 20\/2026 berlaku 22 April 2026/)
  assert.match(tax, /dari usaha dan pekerjaan bebas \(final maupun nonfinal, termasuk luar negeri\)/)
  assert.match(tax, /Penggabungan omzet hanya untuk memeriksa kelayakan, bukan untuk menghitung pajak semua pihak sekaligus/)
  assert.match(help, /Pajak final 0,5% dari omzet berlaku untuk usaha kecil yang memenuhi syarat/)
  assert.match(help, /Dalam kondisi tertentu, omzet pasangan atau anak yang belum dewasa juga ikut digabung/)
  assert.doesNotMatch(help, /PMK|DTP|PP 20|Pasal 17/)
  assert.match(release, /PMK 105\/2025/)
  assert.match(release, /Schema SQLite terbaru: v14/)
})

test('browser Go bridge is same-origin and Vite proxies it server-side', async () => {
  const [bridge, vite] = await Promise.all([read('../src/services/capacitorBridge.js'), read('../vite.config.js')])
  assert.match(bridge, /const DEV_URL = '\/api\/invoke'/)
  assert.doesNotMatch(bridge, /http:\/\/127\.0\.0\.1/)
  assert.match(vite, /'\/api'[\s\S]*?target: 'http:\/\/127\.0\.0\.1:8080'/)
})

test('CI prunes legacy Rust/auth tests left behind when a source ZIP is uploaded over an older branch', async () => {
  const workflow = await read('../.github/workflows/build.yml')
  const cleanup = workflow.indexOf('Remove obsolete files from CI checkout')
  const checks = workflow.indexOf('- name: Frontend / Go checks')
  assert.ok(cleanup >= 0 && checks > cleanup)
  for (const staleTest of ['tests/license-gate.test.mjs', 'tests/pricing.test.mjs', 'tests/tauri-scaffold.test.mjs']) {
    assert.ok(workflow.includes(staleTest), `workflow should remove ${staleTest} before running npm test`)
  }
})
