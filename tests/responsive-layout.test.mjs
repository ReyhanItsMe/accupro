import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (p) => readFile(new URL(p, import.meta.url), 'utf8')

test('sidebar stays docked from the lg breakpoint (64rem) and the drawer is used below it', async () => {
  const hook = await read('../src/hooks/useMediaQuery.js')
  assert.match(hook, /export const DOCKED_SIDEBAR_QUERY = '\(min-width: 64rem\)'/)
  const shell = await read('../src/components/layout/AppShell.jsx')
  assert.match(shell, /useMediaQuery\(DOCKED_SIDEBAR_QUERY\)/)
  assert.match(shell, /docked \? 'pl-72' : ''/)
  assert.match(shell, /<Sidebar open=\{isSidebarOpen\} onClose=\{closeSidebar\} docked=\{docked\} \/>/)
})

test('docked sidebar is not inert, not modal, and has no backdrop or close button', async () => {
  const sidebar = await read('../src/components/organisms/Sidebar.jsx')
  assert.match(sidebar, /const hidden = !docked && !open/)
  assert.match(sidebar, /inert=\{hidden\}/)
  assert.match(sidebar, /aria-modal=\{docked \? undefined : true\}/)
  assert.match(sidebar, /\{!docked && <div\n\s+aria-hidden/)
  assert.match(sidebar, /\{!docked && <button\n\s+type="button"\n\s+onClick=\{onClose\}\n\s+aria-label="Tutup menu"/)
})

test('menu button is hidden while the sidebar is docked; header and bar widen on md and xl', async () => {
  const header = await read('../src/components/organisms/TopHeader.jsx')
  assert.match(header, /\{!docked && <button/)
  assert.match(header, /max-w-3xl items-center justify-between gap-3 px-4 md:max-w-4xl xl:max-w-6xl/)
  const bar = await read('../src/components/organisms/FloatingBar.jsx')
  assert.match(bar, /docked \? 'left-72 right-0' : 'inset-x-0'/)
  assert.match(bar, /max-w-3xl items-center gap-3 md:max-w-4xl xl:max-w-6xl/)
})

test('quick actions wrap in a grid on md and up instead of clipping', async () => {
  const quick = await read('../src/components/organisms/QuickActions.jsx')
  assert.match(quick, /md:overflow-visible/)
  assert.match(quick, /md:grid-cols-6/)
  assert.match(quick, /xl:grid-cols-8/)
})

test('cashier split layout starts at xl so the product column stays usable beside the docked sidebar', async () => {
  const cashier = await read('../src/pages/shop/CashierTab.jsx')
  assert.match(cashier, /xl:grid-cols-\[minmax\(0,1fr\)_minmax\(0,24rem\)\]/)
  assert.doesNotMatch(cashier, /lg:grid-cols-\[minmax\(0,1fr\)_minmax\(0,24rem\)\]/)
})
