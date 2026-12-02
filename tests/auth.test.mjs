import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { authConfigured, authService, parseAuthCallback, publicProfile, rejectComingSoon } from '../src/services/authService.js'
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('callback PKCE menerima deep link dan loopback yang tepat, bukan URL lain', () => {
  assert.deepEqual(parseAuthCallback('accupro://auth/callback?code=one'), { code: 'one' })
  assert.deepEqual(parseAuthCallback('http://localhost:5173/auth/callback?code=two'), { code: 'two' })
  for (const uri of ['https://evil.com/auth/callback?code=x', 'http://localhost:3030/auth/callback?code=x', 'accupro://evil/callback?code=x', 'accupro://auth/callback', 'http://localhost:5173/auth/callback?error=access_denied']) assert.throws(() => parseAuthCallback(uri))
})

test('Google-only profil tidak mengekspor token; email/phone ditolak', async () => {
  assert.equal(authConfigured, false)
  assert.equal(publicProfile(null), null)
  const profile = publicProfile({ id:'abc', email:'user@gmail.com', app_metadata:{ providers:['google'] }, user_metadata:{full_name:'Nama'}, access_token:'secret' })
  assert.deepEqual(profile,{id:'abc',email:'user@gmail.com',name:'Nama',avatarUrl:null,method:'google',provider:'google',offline:false})
  assert.equal(JSON.stringify(profile).includes('secret'), false)
  assert.throws(() => publicProfile({id:'abc',app_metadata:{providers:['email']}}),/Google/)
  assert.throws(() => rejectComingSoon('email'),error => error.code === 'AUTH_PROVIDER_COMING_SOON')
  assert.throws(() => authService.signInWithPhoneOtp(), /Coming Soon/)
  await assert.rejects(authService.getVerifiedProfile(),/belum dikonfigurasi/)
})

test('UI tidak mengaktifkan email/phone; core session Google-only dan adapter konsisten', () => {
  const login=read('src/pages/auth/LoginPage.jsx');const app=read('src/App.jsx');const rust=read('src-tauri/src/services/auth_service.rs')
  assert.match(login,/authService\.signInWithGoogle/)
  assert.match(login,/Coming Soon/)
  assert.doesNotMatch(login,/authService\.signInWithEmail|authService\.sendEmailLink/)
  assert.match(app,/path="\/auth\/callback"/)
  assert.match(rust,/AuthProviderComingSoon/)
  assert.match(read('src/services/tauriBridge.js'),/export const callBackend/)
  assert.doesNotMatch(app,/console\.info\('\[deep-link\]'/)
})
