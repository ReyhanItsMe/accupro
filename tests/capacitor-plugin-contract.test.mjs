import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('Kotlin imports agree with the installed Capacitor Android API', () => {
  const plugin = read('android/app/src/main/java/com/accupro/app/AccuProPlugin.kt')
  const capacitorPlugin = read('node_modules/@capacitor/android/capacitor/src/main/java/com/getcapacitor/Plugin.java')
  const methodAnnotation = read('node_modules/@capacitor/android/capacitor/src/main/java/com/getcapacitor/PluginMethod.java')
  assert.match(plugin, /^import com\.getcapacitor\.PluginMethod$/m)
  assert.match(plugin, /^import androidx\.activity\.result\.ActivityResult$/m)
  assert.match(plugin, /^import com\.getcapacitor\.annotation\.ActivityCallback$/m)
  assert.match(capacitorPlugin, /^import androidx\.activity\.result\.ActivityResult;$/m)
  assert.match(methodAnnotation, /public @interface PluginMethod/)
  assert.doesNotMatch(plugin, /com\.getcapacitor\.(?:annotation\.PluginMethod|activity\.ActivityResult)/)
  assert.match(plugin, /Mobile\.init\(context\.filesDir\.absolutePath, deviceId, key, publicKey\)/)
  assert.match(plugin, /Mobile\.biometricUnlock\(\)/)
  assert.match(plugin, /@ActivityCallback private fun picked(?:Save|Open)/)
  assert.match(read('android/app/src/main/java/com/accupro/app/MainActivity.java'), /registerPlugin\(AccuProPlugin\.class\)/)
  assert.match(read('android/app/build.gradle'), /implementation files\('libs\/accupro-backend\.aar'\)/)
  assert.match(read('android/app/src/main/AndroidManifest.xml'), /android:allowBackup="false"/)
})
