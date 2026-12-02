import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const textExtensions = new Set(['.js', '.jsx', '.css', '.html', '.json', '.svg', '.ts', '.tsx'])
function sourceFiles(directory) {
  return readdirSync(new URL(`../${directory}`, import.meta.url), { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return textExtensions.has(path.slice(path.lastIndexOf('.'))) ? [path] : []
  })
}

test('ordinary text and image selection are disabled while editable and intentional copy surfaces remain usable', () => {
  const styles = read('src/index.css')
  const main = read('src/main.jsx')
  assert.match(styles, /body,\s*body \*\s*\{[^}]*user-select:\s*none/s)
  assert.match(styles, /input,\s*textarea,[\s\S]*?user-select:\s*text\s*!important/)
  assert.match(styles, /\.select-all\s*\{[^}]*user-select:\s*all\s*!important/s)
  assert.match(styles, /img,\s*picture,\s*svg,\s*video,\s*canvas\s*\{[^}]*-webkit-user-drag:\s*none/s)
  assert.match(main, /addEventListener\('dragstart'[\s\S]*closest\('img'\)[\s\S]*preventDefault\(\)/)

  const activation = read('src/components/license/LicenseActivation.jsx')
  const security = read('src/pages/license/SecurityGate.jsx')
  const bugReport = read('src/pages/help/BugReportPage.jsx')
  const storage = read('src/pages/settings/StoragePage.jsx')
  assert.match(activation, /navigator\.clipboard\.writeText\(device\)/)
  assert.match(activation, /data-selectable="true"/)
  assert.match(security, /navigator\.clipboard\.writeText\(recoveryCode\)/)
  assert.match(security, /data-selectable="true"/)
  assert.match(bugReport, /navigator\.clipboard\.writeText\(report\)/)
  assert.match(storage, /select-all break-all/)
})

test('application source contains no em-dash characters', () => {
  for (const path of sourceFiles('src')) {
    assert.doesNotMatch(read(path), /—/, `${path} still contains an em dash`)
  }
})

test('cashier route presents a positive Coming Soon state, not an error or placeholder', () => {
  const app = read('src/App.jsx')
  const page = read('src/pages/tools/ShopComingSoonPage.jsx')
  assert.match(app, /path="shop" element=\{<ShopComingSoonPage \/>\}/)
  assert.match(page, /COMING SOON/)
  assert.match(page, /Kasir AccuPro segera hadir/)
  assert.match(page, /belum tersedia untuk mencatat penjualan/)
  assert.doesNotMatch(page, /placeholder|error/i)
})

test('package and Android metadata agree on the 1.0.0 release', () => {
  const pkg = JSON.parse(read('package.json'))
  const lock = JSON.parse(read('package-lock.json'))
  const gradle = read('android/app/build.gradle')
  assert.equal(pkg.version, '1.0.0')
  assert.equal(lock.version, '1.0.0')
  assert.equal(lock.packages[''].version, '1.0.0')
  assert.match(gradle, /versionName "1\.0\.0"/)
  assert.match(gradle, /versionCode 1000000/)
})
