import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { connectGoogleDrive, driveClient, DRIVE_APPDATA_SCOPE, googleDriveWebSupported } from '../src/services/googleDrive.js'
import { loadGoogleIdentity, requestWebDriveToken } from '../src/services/googleDriveWeb.js'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

function fakeGoogle({ respond } = {}) {
  const record = { initArgs: null, requested: null }
  const google = {
    accounts: {
      oauth2: {
        initTokenClient(args) {
          record.initArgs = args
          return {
            requestAccessToken(options) {
              record.requested = options
              if (respond) respond(args)
            },
          }
        },
      },
    },
  }
  return { google, record }
}

test('the browser token request asks Google for the Drive scope with the web client id', async () => {
  const { google, record } = fakeGoogle({ respond: args => args.callback({ access_token: 'WEB-TOKEN', expires_in: 3599 }) })
  const token = await requestWebDriveToken({ clientId: 'WEB-ID', scope: DRIVE_APPDATA_SCOPE, google })
  assert.deepEqual(token, { accessToken: 'WEB-TOKEN', expiresIn: 3599 })
  assert.equal(record.initArgs.client_id, 'WEB-ID')
  assert.equal(record.initArgs.scope, DRIVE_APPDATA_SCOPE)
  assert.deepEqual(record.requested, { prompt: '' })
})

test('closing the Google popup gives a clear cancel message', async () => {
  const { google } = fakeGoogle({ respond: args => args.error_callback({ type: 'popup_closed' }) })
  await assert.rejects(requestWebDriveToken({ clientId: 'WEB-ID', scope: DRIVE_APPDATA_SCOPE, google }), /dibatalkan/)
})

test('a denied consent is reported with Google error code', async () => {
  const { google } = fakeGoogle({ respond: args => args.callback({ error: 'access_denied' }) })
  await assert.rejects(requestWebDriveToken({ clientId: 'WEB-ID', scope: DRIVE_APPDATA_SCOPE, google }), /access_denied/)
})

test('an origin that is not registered explains where to fix it', async () => {
  const { google } = fakeGoogle({ respond: args => args.error_callback({ type: 'unknown' }) })
  await assert.rejects(requestWebDriveToken({ clientId: 'WEB-ID', scope: DRIVE_APPDATA_SCOPE, google }), /Asal JavaScript yang diotorisasi/)
})

test('the Google script is loaded once and reused when already present', async () => {
  const { google } = fakeGoogle()
  globalThis.google = google
  try {
    const loaded = await loadGoogleIdentity({ createElement: () => { throw new Error('should not inject') }, head: { append() { throw new Error('should not inject') } } })
    assert.equal(loaded, google)
  } finally {
    delete globalThis.google
  }
})

test('the Google script loads through a script tag and reports a network failure', async () => {
  delete globalThis.google
  const appended = []
  const fakeDoc = {
    createElement: () => ({}),
    head: { append: script => { appended.push(script); queueMicrotask(() => script.onerror()) } },
  }
  await assert.rejects(loadGoogleIdentity(fakeDoc), /Gagal memuat layanan login Google/)
  assert.equal(appended[0].src, 'https://accounts.google.com/gsi/client')
})

test('connecting in the browser stores the token and the Drive client sends it as a bearer token', async () => {
  const previousFetch = globalThis.fetch
  let authorization = null
  globalThis.fetch = async (url, init) => {
    authorization = init.headers.Authorization
    return { ok: true, status: 200, json: async () => ({ files: [] }) }
  }
  try {
    const result = await connectGoogleDrive({ clientId: 'WEB-ID', timeoutMs: 1000, webToken: async () => ({ accessToken: 'WEB-TOKEN', expiresIn: 3600 }) })
    assert.deepEqual(result, { email: '' })
    assert.deepEqual(await driveClient().list(), [])
    assert.equal(authorization, 'Bearer WEB-TOKEN')
  } finally {
    globalThis.fetch = previousFetch
  }
})

test('a browser login that never completes times out with a message', async () => {
  await assert.rejects(connectGoogleDrive({ clientId: 'WEB-ID', timeoutMs: 20, webToken: () => new Promise(() => {}) }), /terlalu lama/)
})

test('the browser login path is off outside the development server', async () => {
  assert.equal(googleDriveWebSupported(), false)
  await assert.rejects(connectGoogleDrive({ clientId: 'WEB-ID', timeoutMs: 1000 }), /hanya tersedia di mode pengembangan/)
})

test('the development login path is wired into the Drive section only for dev browsers', () => {
  const page = read('src/pages/settings/StoragePage.jsx')
  assert.match(page, /googleDriveWebSupported\(\)/)
  assert.match(page, /Mode browser \(pengembangan\)/)
  assert.match(read('.gitignore'), /^\.env\.\*$/m)
})
