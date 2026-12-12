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

test('privacy page states the Drive scope, encryption, deletion, and Limited Use commitments', () => {
  const pages = read('src/landing/LandingPages.jsx')
  assert.match(pages, /auth\/drive\.appdata/)
  assert.match(pages, /Limited Use/)
  assert.match(pages, /Google tidak memegang kode pemulihan/)
  assert.match(pages, /tidak menghapus file cadangan yang sudah ada di Drive/)
  assert.match(pages, /tidak menjual data Anda/)
})

test('public pages contain no placeholders or unfinished markers', () => {
  const combined = ['src/landing/LandingPages.jsx', 'src/landing/SiteFrame.jsx', 'src/landing/siteContent.js'].map(read).join('\n')
  assert.doesNotMatch(combined, /\bTODO\b|\bXXX\b|lorem|\[isi|\{\{/i)
})

test('the landing does not claim a Windows or Linux download or a live Kasir', () => {
  const pages = read('src/landing/LandingPages.jsx')
  assert.doesNotMatch(pages, /Windows|Linux|\.exe|AppImage/)
  assert.match(pages, /Toko\/Kasir masih dalam pengembangan/)
})
