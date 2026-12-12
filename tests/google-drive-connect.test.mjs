import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { connectGoogleDrive, createDriveClient, DRIVE_APPDATA_SCOPE, friendlySignInError } from '../src/services/googleDrive.js'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

function fakePlugin({ signIn, initialize } = {}) {
  const calls = []
  return {
    calls,
    initialize: async (options) => { calls.push(['initialize', options]); if (initialize) return initialize(options) },
    signIn: async (options) => { calls.push(['signIn', options]); return signIn ? signIn(options) : { email: 'a@b.c', authentication: { accessToken: 'T' } } },
    signOut: async () => {},
  }
}

test('initialize runs before signIn and carries the web client id and the Drive scope as a string', async () => {
  const plugin = fakePlugin()
  const result = await connectGoogleDrive({ plugin, clientId: 'WEB-ID', timeoutMs: 1000 })
  assert.deepEqual(result, { email: 'a@b.c' })
  assert.deepEqual(plugin.calls.map(([name]) => name), ['initialize', 'signIn'])
  const [, init] = plugin.calls[0]
  assert.equal(init.clientId, 'WEB-ID')
  assert.equal(init.scopes, DRIVE_APPDATA_SCOPE)
  assert.equal(typeof init.scopes, 'string')
})

test('progress is reported to the button area while the account picker is open', async () => {
  const statuses = []
  await connectGoogleDrive({ plugin: fakePlugin(), clientId: 'WEB-ID', timeoutMs: 1000, onStatus: text => statuses.push(text) })
  assert.ok(statuses.some(text => /Menyiapkan login/.test(text)))
  assert.ok(statuses.some(text => /Membuka pilihan akun/.test(text)))
})

test('a sign-in that never returns fails with a timeout message instead of spinning forever', async () => {
  const plugin = fakePlugin({ signIn: () => new Promise(() => {}) })
  await assert.rejects(connectGoogleDrive({ plugin, clientId: 'WEB-ID', timeoutMs: 20 }), /terlalu lama/)
})

test('a plugin whose initialize never returns fails with a restart hint instead of spinning', async () => {
  const plugin = fakePlugin({ initialize: () => new Promise(() => {}) })
  await assert.rejects(connectGoogleDrive({ plugin, clientId: 'WEB-ID', timeoutMs: 20 }), /tidak merespons/)
  assert.deepEqual(plugin.calls.map(([name]) => name), ['initialize'])
})

test('the first status is set before the plugin is loaded, so a stall there is visible', () => {
  const source = read('src/services/googleDrive.js')
  const status = source.indexOf("onStatus?.('Menyiapkan login Google…')")
  const load = source.indexOf('await withTimeout(loadAuth()')
  assert.ok(status > 0 && load > status)
})

test('a cancelled picker shows a clear message', async () => {
  const plugin = fakePlugin({ signIn: () => Promise.reject(new Error('The user canceled the sign-in flow.')) })
  await assert.rejects(connectGoogleDrive({ plugin, clientId: 'WEB-ID', timeoutMs: 1000 }), /dibatalkan/)
})

test('the plugin rejecting because initialize was skipped gets an actionable message', async () => {
  assert.match(friendlySignInError(new Error('Google services are not ready. Please call initialize() first')), /belum siap/)
})

test('a missing web client id is reported before any native call', async () => {
  const plugin = fakePlugin()
  await assert.rejects(connectGoogleDrive({ plugin, clientId: '', timeoutMs: 1000 }), /belum dikonfigurasi/)
  assert.equal(plugin.calls.length, 0)
})

test('a 403 from Drive asks the user to reconnect for the Drive permission', async () => {
  const client = createDriveClient({
    fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({}) }),
    getToken: async () => 'T',
  })
  await assert.rejects(client.list(), /Izin Google Drive belum lengkap/)
})

test('the Android plugin patch requests the Drive scope for the access token, not only profile and email', () => {
  const patch = read('patches/@southdevs+capacitor-google-auth+7.0.0.patch')
  assert.match(patch, /\+\s+private String tokenScopes/)
  assert.match(patch, /\+.*manager\.getAuthToken\(account, "oauth2:" \+ tokenScopes/)
})

test('the Drive section shows progress and errors next to the button', () => {
  const page = read('src/pages/settings/StoragePage.jsx')
  assert.match(page, /role="status"[^}]*\{driveStatus\}/)
  assert.match(page, /role="alert"[^}]*\{driveError\}/)
  assert.doesNotMatch(page, /setError\(err\.message \|\| 'Gagal masuk ke Google Drive/)
})
