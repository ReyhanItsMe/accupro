import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { NAV_ITEMS, SIDEBAR_SECTIONS } from '../src/config/navItems.js'
import { QUICK_ACTIONS } from '../src/config/quickActions.js'

const appSource = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
const paths = new Set(['/', ...[...appSource.matchAll(/<Route path="([^"]+)"/g)].map(match => `/${match[1]}`)])

test('setiap item menu samping dan menu cepat punya rute terdaftar', () => {
  const items = [...NAV_ITEMS, ...SIDEBAR_SECTIONS.flatMap(section => section.items), ...QUICK_ACTIONS]
  const missing = items.filter(item => !paths.has(item.to))
  assert.deepEqual(missing.map(item => item.label), [])
  assert.equal(NAV_ITEMS.at(-1).to, '/statistics')
  assert.equal(NAV_ITEMS.at(-1).label, 'Statistik')
})

test('Bantuan, Lapor Bug dan wallpaper offline terdaftar', () => {
  assert.ok(paths.has('/help'))
  assert.ok(paths.has('/help/bug'))
  assert.ok(!existsSync(new URL('../src/assets/backgrounds/finance-wallpaper.png', import.meta.url)), 'wallpaper ships as WebP only')
  assert.ok(existsSync(new URL('../src/assets/backgrounds/finance-wallpaper.webp', import.meta.url)))
})
