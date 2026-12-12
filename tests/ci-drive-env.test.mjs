import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('the frontend build step receives the Google Drive client id and admin WhatsApp from repository secrets', () => {
  const workflow = read('.github/workflows/build.yml')
  const step = workflow.slice(workflow.indexOf('- name: Frontend / Go checks'), workflow.indexOf('- name: Install Go mobile tools'))
  assert.match(step, /env:\n\s+(#[^\n]*\n\s+)?VITE_GOOGLE_WEB_CLIENT_ID: \$\{\{ secrets\.VITE_GOOGLE_WEB_CLIENT_ID \}\}/)
  assert.match(step, /VITE_ADMIN_WHATSAPP: \$\{\{ secrets\.VITE_ADMIN_WHATSAPP \}\}/)
  const runAt = step.indexOf('run: |')
  assert.ok(step.indexOf('VITE_GOOGLE_WEB_CLIENT_ID') < runAt, 'env must be declared before the run block')
  assert.ok(step.indexOf('npm run build', runAt) > runAt, 'npm run build must run inside that step')
})

test('the Google Auth plugin is patched on install to drop its unused jcenter and AGP buildscript', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.match(pkg.scripts.postinstall, /patch-package/)
  assert.ok(pkg.devDependencies['patch-package'])
  const patchFile = 'patches/@southdevs+capacitor-google-auth+7.0.0.patch'
  assert.ok(existsSync(new URL(`../${patchFile}`, import.meta.url)))
  const patch = read(patchFile)
  assert.match(patch, /-buildscript \{/)
  assert.match(patch, /-    jcenter\(\)/)
  assert.doesNotMatch(patch, /^\+.*jcenter/m)
})

test('the plugin version in package.json matches the patch file name', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.dependencies['@southdevs/capacitor-google-auth'], '7.0.0')
  assert.ok(readdirSync(fileURLToPath(new URL('../patches/', import.meta.url))).includes('@southdevs+capacitor-google-auth+7.0.0.patch'))
})
