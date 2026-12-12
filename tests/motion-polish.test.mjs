import { readFile } from 'node:fs/promises'
import test from 'node:test'
import assert from 'node:assert/strict'

const source = path => readFile(new URL(path, import.meta.url), 'utf8')

test('isi halaman naik dan memudar berurutan lewat satu aturan CSS bersama', async () => {
  const css = await source('../src/index.css')
  assert.match(css, /@keyframes rise/)
  assert.match(css, /\.reveal-deep > \* > :not\(\[data-workspace\]\)/)
  assert.match(css, /\.reveal > :nth-child\(n\+6\)/)
  assert.match(css, /\.reveal-deep > \* > \[data-workspace\] > :nth-child\(2\)/)
})

test('gerak dimatikan untuk pengguna yang meminimalkan animasi, termasuk jeda', async () => {
  const css = await source('../src/index.css')
  const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
  assert.match(block, /animation-delay: 0ms !important/)
  assert.match(block, /transition-delay: 0ms !important/)
})

test('AppShell memakai wrapper stagger, exit halaman, dan MotionConfig reduced motion', async () => {
  const shell = await source('../src/components/layout/AppShell.jsx')
  assert.match(shell, /<MotionConfig reducedMotion="user">/)
  assert.match(shell, /className="reveal-deep"/)
  assert.match(shell, /initial=\{false\}/)
  assert.match(shell, /exit=\{\{ opacity: 0, y: -4, pointerEvents: 'none' \}\}/)
})

test('Workspace menandai kolomnya agar stagger tidak menggandakan animasi', async () => {
  const workspace = await source('../src/components/layout/Workspace.jsx')
  assert.match(workspace, /<div data-workspace /)
})

test('halaman di luar AppShell ikut naik: 404, kunci, dan migrasi', async () => {
  const [notFound, security, legacy] = await Promise.all([
    source('../src/pages/NotFoundPage.jsx'),
    source('../src/pages/license/SecurityGate.jsx'),
    source('../src/pages/license/LegacyMigrationGate.jsx'),
  ])
  assert.match(notFound, /<main className="reveal /)
  assert.match(security, /<main className="reveal /)
  assert.match(legacy, /<main className="reveal /)
})

test('sidebar tetap tanpa stagger, dan tidak ada library animasi baru', async () => {
  const [sidebar, pkg] = await Promise.all([
    source('../src/components/organisms/Sidebar.jsx'),
    source('../package.json'),
  ])
  assert.doesNotMatch(sidebar, /reveal/)
  assert.match(pkg, /"motion": "\^14/)
})
