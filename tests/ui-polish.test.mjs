import { readFile } from 'node:fs/promises'
import test from 'node:test'
import assert from 'node:assert/strict'

const source = path => readFile(new URL(path, import.meta.url), 'utf8')

test('pemilih periode memakai popup AccuPro, bukan picker bulan native Android', async () => {
  const [input, month] = await Promise.all([
    source('../src/components/atoms/Input.jsx'),
    source('../src/components/atoms/MonthField.jsx'),
  ])
  assert.match(input, /type === 'month'[\s\S]*?<MonthField/)
  assert.match(month, /<Overlay title=\{label \|\| 'Pilih bulan'\}/)
  assert.match(month, /onChange\?\.\(\{ target: \{ value: nextValue, name \} \}\)/)
  assert.match(month, />Setel</)
  assert.doesNotMatch(month, /<input[^>]+type=/)
})

test('pencarian pilihan tidak memfokus otomatis; keyboard hanya dibuka lewat tombol cari', async () => {
  const select = await source('../src/components/atoms/Select.jsx')
  assert.doesNotMatch(select, /initialFocusRef=/)
  assert.match(select, /function beginSearch\(\)[\s\S]*?searchRef\.current\?\.focus\(\)/)
  assert.match(select, /onClick=\{beginSearch\}[\s\S]*?Cari pilihan/)
})

test('sidebar mempertahankan animasi drawer, tanpa animasi item berurutan', async () => {
  const sidebar = await source('../src/components/organisms/Sidebar.jsx')
  assert.match(sidebar, /transition-\[translate\] duration-300/)
  assert.doesNotMatch(sidebar, /stagger|transitionDelay|itemMotion|rowIndex/)
})

test('popup memakai animasi spring dan header berbagi tiga wallpaper modul', async () => {
  const [overlay, styles, header] = await Promise.all([
    source('../src/components/atoms/Overlay.jsx'),
    source('../src/index.css'),
    source('../src/components/molecules/PageHeader.jsx'),
  ])
  assert.match(overlay, /animate-pop-spring/)
  assert.match(styles, /@keyframes pop-spring/)
  assert.match(header, /finance-wallpaper\.webp/)
  assert.match(header, /dashboard-hero\.jpg/)
  assert.match(header, /operations-wallpaper\.webp/)
  assert.match(header, /LEDGER_EYEBROWS/)
  assert.match(header, /OPERATIONS_EYEBROWS/)
})
