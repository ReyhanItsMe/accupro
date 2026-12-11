import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FORM_HELP, FORM_HELP_AREAS, FORM_HELP_BY_ID } from '../src/pages/help/formHelpContent.js'

const projectRoot = fileURLToPath(new URL('../', import.meta.url))
const read = path => readFileSync(join(projectRoot, path), 'utf8')

function sourceFiles(directory) {
  return readdirSync(directory).flatMap(name => {
    const path = join(directory, name)
    return statSync(path).isDirectory() ? sourceFiles(path) : [path]
  }).filter(path => /\.(jsx?|mjs)$/.test(path))
}

const usedIds = sourceFiles(join(projectRoot, 'src'))
  .flatMap(path => [...readFileSync(path, 'utf8').matchAll(/<FormHelp id="([^"]+)"/g)].map(match => match[1]))

test('setiap ikon (?) di form punya penjelasan, dan setiap penjelasan dipasang di form', () => {
  assert.ok(usedIds.length >= 38, `hanya ${usedIds.length} ikon terpasang`)
  for (const id of usedIds) assert.ok(FORM_HELP_BY_ID[id], `ikon ${id} tidak punya penjelasan`)
  for (const item of FORM_HELP) assert.ok(usedIds.includes(item.id), `penjelasan ${item.id} tidak dipasang di form mana pun`)
  assert.equal(new Set(usedIds).size, usedIds.length, 'ada id ikon yang dipakai dua kali')
})

test('setiap penjelasan lengkap: isi, cara mengisi, dan fungsi', () => {
  const ids = FORM_HELP.map(item => item.id)
  assert.equal(new Set(ids).size, ids.length, 'id penjelasan harus unik')
  for (const item of FORM_HELP) {
    assert.ok(FORM_HELP_AREAS.includes(item.area), `${item.id} memakai area yang tidak terdaftar`)
    assert.ok(item.title.length > 0, `${item.id} tanpa judul`)
    assert.ok(item.isi.length >= 40, `${item.id} isi form terlalu pendek`)
    assert.ok(Array.isArray(item.cara) && item.cara.length >= 2, `${item.id} cara mengisi kurang dari dua langkah`)
    for (const step of item.cara) assert.ok(step.length >= 6, `${item.id} ada langkah yang terlalu pendek`)
    assert.ok(item.fungsi.length >= 40, `${item.id} fungsi terlalu pendek`)
  }
})

test('penjelasan memakai bahasa awam: tanpa istilah pemrograman dan tanpa tanda hubung panjang', () => {
  const texts = FORM_HELP.map(item => [item.title, item.isi, item.fungsi, ...item.cara].join(' ')).join(' ')
  const coding = /\b(API|JSON|SQL|SQLite|database|backend|endpoint|localStorage|cache|server|framework|query|IndexedDB)\b/
  assert.doesNotMatch(texts, coding)
  assert.doesNotMatch(texts, /[\u2013\u2014]/, 'jangan pakai tanda hubung panjang atau en dash')
  assert.doesNotMatch(texts, /\bPMK\b|\bDTP\b|\bPasal\b|\bPP \d/, 'jangan pakai nomor peraturan di penjelasan form')
})

test('Pusat Bantuan memuat penjelasan per form dan FAQ berbahasa sederhana', () => {
  const help = read('src/pages/help/HelpPage.jsx')
  const helper = read('src/components/molecules/FormHelp.jsx')
  assert.match(help, /FORM_HELP\.map|FORM_HELP_AREAS\.map/)
  assert.match(help, /id=\{`form-\$\{item\.id\}`\}/)
  assert.match(help, /useLocation/)
  assert.match(helper, /Apa isi dan cara mengisi form ini\?/)
  assert.match(helper, /to=\{`\/help#form-\$\{id\}`\}/)
  assert.match(helper, /aria-expanded=\{open\}/)
  assert.doesNotMatch(help, /PMK|DTP|Pasal 17|PP 20|NPWP/)
})

test('ikon bantuan memakai tombol yang bisa diakses dengan keyboard', () => {
  const helper = read('src/components/molecules/FormHelp.jsx')
  assert.match(helper, /<button\s+type="button"/)
  assert.match(helper, /aria-controls=\{panelId\}/)
  assert.match(helper, /min-h-9/)
})
