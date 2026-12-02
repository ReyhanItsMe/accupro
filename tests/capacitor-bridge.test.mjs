import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as bridge from '../src/services/capacitorBridge.js'
import * as legacy from '../src/services/tauriBridge.js'

const source = readFileSync(new URL('../src/services/capacitorBridge.js', import.meta.url), 'utf8')

test('backend bridge only depends on Capacitor and Go, and legacy UI delegates to it', () => {
  assert.doesNotMatch(source, /tauri|rust|__TAURI_INTERNALS__|android-fs/i)
  assert.match(source, /registerPlugin\('AccuProNative'\)/)
  assert.equal(legacy.callBackend, bridge.callBackend)
  assert.equal(legacy.callCommand, bridge.callCommand)
  assert.equal(legacy.httpCommand, bridge.httpCommand)
  assert.equal(legacy.isRealBackend, bridge.isRealBackend)
  assert.equal(legacy.isTauri, bridge.isNative)
})

test('new adapter keeps wrapped args and reports backend errors', async () => {
  const args = { payload: { pin: '123456' } }
  let sent
  assert.deepEqual(await bridge.httpCommand('unlock_pin', args, async (url, options) => {
    sent = { url, options }
    return { ok: true, json: async () => ({ configured: true, unlocked: true }) }
  }), { configured: true, unlocked: true })
  assert.equal(sent.url, 'http://127.0.0.1:8080/api/invoke')
  assert.deepEqual(JSON.parse(sent.options.body), { cmd: 'unlock_pin', args })
  await assert.rejects(bridge.httpCommand('unlock_pin', args, async () => ({
    ok: false, status: 403, json: async () => ({ code: 'PIN_INVALID', error: 'PIN salah' }),
  })), err => err.code === 'PIN_INVALID' && /PIN salah/.test(err.message))
  assert.equal(await bridge.callCommand('demo', args, input => input), args)
})
