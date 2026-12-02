import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { patchActivity, patchManifest, prepareAndroid } from '../scripts/prepare-android.mjs'

const fixture = `package com.prixmastudio.accupro

import android.os.Bundle
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }
}
`
const source = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')

test('patch native tidak menghapus hooks Tauri dan hanya dipasang sekali', () => {
  const patched = patchActivity(fixture)
  assert.match(patched, /enableEdgeToEdge\(\)/)
  assert.match(patched, /super\.onCreate\(savedInstanceState\)/)
  assert.match(patched, /WindowInsetsCompat\.Type\.systemBars\(\) or WindowInsetsCompat\.Type\.displayCutout\(\)/)
  assert.match(patched, /view\.setPadding\(bars\.left, bars\.top, bars\.right, bars\.bottom\)/)
  assert.match(patched, /isAppearanceLightStatusBars = true/)
  assert.match(patched, /isAppearanceLightNavigationBars = false/)
  assert.equal(patchActivity(patched), patched)
  assert.throws(() => patchActivity('class OtherActivity {}'), /Template Tauri berubah/)
})

test('prepare Android mengubah generated Kotlin dan menyalin ikon launcher', () => {
  const root = mkdtempSync(join(tmpdir(), 'accupro-android-'))
  try {
    const java = join(root, 'src-tauri/gen/android/app/src/main/java/com/prixmastudio/accupro')
    const iconDir = join(root, 'src-tauri/icons/android/mipmap-mdpi')
    mkdirSync(java, { recursive: true })
    mkdirSync(iconDir, { recursive: true })
    writeFileSync(join(java, 'MainActivity.kt'), fixture)
    writeFileSync(join(root, 'src-tauri/gen/android/app/src/main/AndroidManifest.xml'), '<?xml version="1.0"?><manifest xmlns:android="http://schemas.android.com/apk/res/android"><application /></manifest>')
    writeFileSync(join(iconDir, 'ic_launcher.png'), 'icon-accupro')
    const first = prepareAndroid(root)
    assert.equal(first.changed, true)
    assert.equal(first.icons, 1)
    assert.equal(prepareAndroid(root).changed, false)
    const manifest = readFileSync(join(root, 'src-tauri/gen/android/app/src/main/AndroidManifest.xml'), 'utf8')
    assert.match(manifest, /android.permission.USE_BIOMETRIC/)
    assert.match(manifest, /android:allowBackup="false"/)
    assert.equal(patchManifest(manifest), manifest)
    assert.match(readFileSync(join(java, 'AccuProDbKey.kt'), 'utf8'), /AndroidKeyStore/)
    assert.equal(readFileSync(join(root, 'src-tauri/gen/android/app/src/main/res/mipmap-mdpi/ic_launcher.png'), 'utf8'), 'icon-accupro')
    assert.ok(existsSync(join(root, 'src-tauri/gen/android/app/src/main/java/com/prixmastudio/accupro/MainActivity.kt')))
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('header, bar bawah, gate lisensi, dan viewport menjaga safe area; Android tidak menggandakan inset', () => {
  assert.match(source('index.html'), /viewport-fit=cover/)
  assert.match(source('src/index.css'), /--app-safe-top: env\(safe-area-inset-top/)
  assert.match(source('src/index.css'), /:root\.accupro-native-android/)
  assert.match(source('src/main.jsx'), /isTauri\(\).*Android/i)
  assert.match(source('src/components/organisms/TopHeader.jsx'), /pt-\[var\(--app-safe-top\)\]/)
  assert.match(source('src/components/organisms/FloatingBar.jsx'), /--app-safe-bottom/)
  assert.match(source('src/pages/license/PaidGate.jsx'), /--app-safe-top/)
  assert.match(source('src/components/organisms/Sidebar.jsx'), /--app-safe-top/)
})
