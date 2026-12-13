import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = path => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8')

test('Vercel builds the landing mode and serves the SPA rewrite', () => {
  const vercel = JSON.parse(read('vercel.json'))
  assert.equal(vercel.buildCommand, 'npm run build:landing')
  assert.equal(vercel.outputDirectory, 'dist')
  assert.deepEqual(vercel.rewrites, [{ source: '/(.*)', destination: '/index.html' }])
  assert.match(JSON.parse(read('package.json')).scripts['build:landing'], /vite build --mode landing/)
})

test('main.jsx picks the landing or the full app by build mode, with dynamic imports', () => {
  const main = read('src/main.jsx')
  assert.match(main, /import\.meta\.env\.MODE === 'landing'/)
  assert.match(main, /import\('\.\/landing\/LandingApp\.jsx'\)/)
  assert.match(main, /import\('\.\/App\.jsx'\)/)
  assert.doesNotMatch(main, /^import App from/m, 'App must not be statically imported or it is bundled into the landing build')
})

test('landing routes cover the public pages and send everything else to the home page', () => {
  const app = read('src/landing/LandingApp.jsx')
  assert.match(app, /<Route index element=\{<LandingPage \/>\}/)
  assert.match(app, /path="privacy" element=\{<PrivacyPage \/>\}/)
  assert.match(app, /path="terms" element=\{<TermsPage \/>\}/)
  assert.match(app, /path="\*" element=\{<Navigate to="\/" replace \/>\}/)
})

test('landing code does not import the application pages or layout', () => {
  for (const file of ['src/landing/LandingApp.jsx', 'src/landing/LandingPages.jsx', 'src/landing/SiteFrame.jsx', 'src/landing/siteContent.js']) {
    assert.ok(existsSync(fileURLToPath(new URL(`../${file}`, import.meta.url))), `${file} missing`)
    const source = read(file)
    assert.doesNotMatch(source, /from ['"]\.\.\/(pages|components|services|hooks|config)\//, `${file} imports app code`)
  }
})

test('privacy page says data stays on the device, no Google sign-in, and no selling of data', () => {
  const pages = read('src/landing/LandingPages.jsx')
  assert.match(pages, /AccuPro tidak meminta login atau akses ke akun Google/)
  assert.match(pages, /Data pembukuan Anda disimpan di perangkat Anda/)
  assert.match(pages, /tidak menjual data Anda/)
  assert.doesNotMatch(pages, /drive|googleapis|Limited Use/i)
})

test('public pages contain no placeholders or unfinished markers', () => {
  const combined = ['src/landing/LandingPages.jsx', 'src/landing/SiteFrame.jsx', 'src/landing/siteContent.js'].map(read).join('\n')
  assert.doesNotMatch(combined, /\bTODO\b|\bXXX\b|lorem|\[isi|\{\{/i)
})

test('the landing links Windows and Linux only through the release page, never as direct installers', () => {
  const pages = read('src/landing/LandingPages.jsx')
  assert.doesNotMatch(pages, /\.exe|AppImage|\.deb\b/)
  assert.doesNotMatch(pages, /Toko\/Kasir masih dalam pengembangan/, 'Kasir is shipped and must not be described as unfinished')
  assert.match(pages, /halaman rilis/)
})

test('download buttons point to the latest published release, not the draft list', () => {
  const content = read('src/landing/siteContent.js')
  assert.match(content, /LATEST_RELEASE_URL = `\$\{REPO_URL\}\/releases\/latest`/)
  const pages = read('src/landing/LandingPages.jsx')
  const uses = pages.match(/href=\{LATEST_RELEASE_URL\}/g) ?? []
  assert.ok(uses.length >= 2, 'hero and bottom download buttons must use LATEST_RELEASE_URL')
  assert.match(read('src/landing/SiteFrame.jsx'), /href=\{LATEST_RELEASE_URL\}/)
})

test('landing features are grouped and cover the shipped menus', () => {
  const content = read('src/landing/siteContent.js')
  for (const word of ['Jurnal', 'Buku besar', 'Neraca', 'Laba rugi', 'Invoice', 'Gaji', 'Aset tetap', 'Kasir', 'Cadangan', 'PIN']) {
    assert.match(content, new RegExp(word), `feature list is missing "${word}"`)
  }
  assert.doesNotMatch(content, /drive|googleapis|Limited Use/i)
})

test('Open Graph and Twitter tags use the production URL and an existing image', () => {
  const html = read('index.html')
  assert.match(html, /property="og:image" content="https:\/\/accupro\.prixmastudio\.web\.id\/og-image\.jpg"/)
  assert.match(html, /property="og:title"/)
  assert.match(html, /name="twitter:card" content="summary_large_image"/)
  assert.ok(existsSync(fileURLToPath(new URL('../public/og-image.jpg', import.meta.url))), 'public/og-image.jpg missing')
})

test('npm run dev:web serves the landing mode on port 8000', () => {
  const script = JSON.parse(read('package.json')).scripts['dev:web']
  assert.match(script, /vite --mode landing/)
  assert.match(script, /--port 8000/)
  assert.match(script, /--host 0\.0\.0\.0/)
})

test('every image referenced by the landing exists in public/', () => {
  const sources = ['src/landing/LandingPages.jsx', 'src/landing/LandingVisuals.jsx']
  const refs = new Set()
  for (const file of sources) for (const m of read(file).matchAll(/["'](\/landing\/[^"']+\.webp)["']/g)) refs.add(m[1])
  for (const m of read('src/landing/LandingPages.jsx').matchAll(/src: '(\/landing\/[^']+)'/g)) refs.add(m[1])
  assert.ok(refs.size >= 7, `expected many landing images, found ${refs.size}`)
  for (const ref of refs) {
    assert.ok(existsSync(fileURLToPath(new URL(`../public${ref}`, import.meta.url))), `${ref} missing from public/`)
  }
})

test('landing states that AccuPro is free and has no ads', () => {
  const copy = read('src/landing/LandingPages.jsx') + read('src/landing/siteContent.js')
  assert.match(copy, /Gratis 100%/)
  assert.match(copy, /tanpa iklan/)
})
