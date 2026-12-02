import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ONBOARDING_COMPLETED_KEY, ONBOARDING_STEPS } from '../src/config/onboardingTour.js'

const projectRoot = fileURLToPath(new URL('../', import.meta.url))
const read = path => readFileSync(join(projectRoot, path), 'utf8')

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return /\.jsx?$/.test(entry.name) ? [path] : []
  })
}

function findTourTargets() {
  const targets = new Set()
  for (const path of sourceFiles(join(projectRoot, 'src'))) {
    const source = readFileSync(path, 'utf8')
    for (const [, target] of source.matchAll(/data-tour\s*=\s*["']([^"']+)["']/g)) targets.add(target)
    for (const [, target] of source.matchAll(/dataTour\s*=\s*["']([^"']+)["']/g)) targets.add(target)
    for (const [, expression] of source.matchAll(/dataTour\s*=\s*\{([^}]*)\}/g)) {
      for (const [, target] of expression.matchAll(/["']([A-Za-z][A-Za-z0-9-]*)["']/g)) targets.add(target)
    }
  }
  return targets
}

test('panduan mencakup fitur utama di lebih dari 15 langkah dinamis dan semua target terdaftar', () => {
  assert.ok(ONBOARDING_STEPS.length > 15, 'jumlah langkah tidak boleh dibatasi pada contoh 15')
  assert.equal(new Set(ONBOARDING_STEPS.map(step => step.target)).size, ONBOARDING_STEPS.length)

  const app = read('src/App.jsx')
  const registeredRoutes = new Set([...app.matchAll(/<Route\s+path="([^"]+)"/g)].map(([, path]) => `/${path.replace(/^\/+/, '')}`))
  const targets = findTourTargets()

  for (const step of ONBOARDING_STEPS) {
    assert.ok(step.path.startsWith('/'), `rute panduan tidak valid: ${step.path}`)
    assert.ok(step.title.trim() && step.description.trim(), `panduan ${step.target} harus punya ringkasan singkat`)
    assert.ok(targets.has(step.target), `target ${step.target} belum dipasang di UI`)
    if (step.path === '/') assert.match(app, /<Route\s+index\b/)
    else assert.ok(registeredRoutes.has(step.path), `rute panduan ${step.path} tidak terdaftar di App.jsx`)
  }

  const requiredFeatureRoutes = [
    '/journal', '/journal/new', '/journal/accounts', '/journal/ledger', '/journal/adjustment', '/journal/closing',
    '/invoice', '/bills', '/receivable', '/payable', '/calendar', '/banking', '/transfer',
    '/reports', '/reports/balance-sheet', '/reports/income-statement', '/reports/cash-flow',
    '/reports/trial-balance', '/reports/equity-changes', '/reports/budget', '/statistics',
    '/notifications', '/payroll', '/tax', '/inventory', '/assets', '/calculator', '/calculator/ppn',
    '/calculator/discount', '/tools/currency', '/categories', '/scan', '/export', '/storage',
    '/settings', '/settings/business', '/settings/fiscal', '/settings/format', '/settings/security',
    '/settings/data', '/help', '/help/bug',
  ]
  for (const path of requiredFeatureRoutes) {
    assert.ok(ONBOARDING_STEPS.some(step => step.path === path), `fitur penting ${path} belum masuk panduan`)
  }
})

test('panduan menahan interaksi latar, bisa melewati langkah/semua, dan bisa diputar ulang dari Bantuan', () => {
  const provider = read('src/components/onboarding/OnboardingTourProvider.jsx')
  const appShell = read('src/components/layout/AppShell.jsx')
  const help = read('src/pages/help/HelpPage.jsx')
  assert.ok(ONBOARDING_COMPLETED_KEY)
  assert.match(provider, /inert=\{active \|\| undefined\}/)
  assert.match(provider, /aria-modal="true"/)
  assert.match(provider, /Lewati semua/)
  assert.match(provider, />Lewati</)
  assert.match(provider, /\(\{stepIndex \+ 1\}\/\{stepCount\}\)/)
  assert.match(provider, /stepCount: ONBOARDING_STEPS\.length/)
  assert.match(provider, /ONBOARDING_COMPLETED_KEY/)
  assert.match(appShell, /<OnboardingTourProvider>/)
  assert.match(help, /Mulai panduan fitur \(\{stepCount\} langkah\)/)
  assert.match(help, /useOnboardingTour/)
})
