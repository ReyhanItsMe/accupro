import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('the frontend build step receives the admin WhatsApp number from repository secrets', () => {
  const workflow = read('.github/workflows/build.yml')
  const step = workflow.slice(workflow.indexOf('- name: Frontend / Go checks'), workflow.indexOf('- name: Install Go mobile tools'))
  assert.match(step, /VITE_ADMIN_WHATSAPP: \$\{\{ secrets\.VITE_ADMIN_WHATSAPP \}\}/)
  const runAt = step.indexOf('run: |')
  assert.ok(step.indexOf('VITE_ADMIN_WHATSAPP') < runAt, 'env must be declared before the run block')
  assert.ok(step.indexOf('npm run build', runAt) > runAt, 'npm run build must run inside that step')
})

test('no Google sign-in or Drive secret is left in the build', () => {
  const workflow = read('.github/workflows/build.yml')
  assert.doesNotMatch(workflow, /VITE_GOOGLE_WEB_CLIENT_ID/)
  assert.doesNotMatch(read('.env.example'), /VITE_GOOGLE_WEB_CLIENT_ID/)
  assert.doesNotMatch(read('package.json'), /southdevs|patch-package/)
  assert.doesNotMatch(read('android/app/capacitor.build.gradle'), /google-auth/)
  assert.doesNotMatch(read('android/capacitor.settings.gradle'), /google-auth/)
})
