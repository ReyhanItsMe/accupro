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
  assert.match(plugin, /Mobile\.init\(context\.applicationInfo\.dataDir, deviceId, key, publicKey\)/)
  assert.match(plugin, /Mobile\.biometricUnlock\(\)/)
  assert.match(plugin, /@ActivityCallback private fun picked(?:Save|Open)/)
  assert.match(read('android/app/src/main/java/com/accupro/app/MainActivity.java'), /registerPlugin\(AccuProPlugin\.class\)/)
  assert.match(read('android/app/build.gradle'), /implementation files\('libs\/accupro-backend\.aar'\)/)
  assert.match(read('android/app/src/main/AndroidManifest.xml'), /android:allowBackup="false"/)
  const gradle = read('android/app/build.gradle')
  assert.match(gradle, /applicationId "com\.prixmastudio\.accupro"/)
  assert.match(gradle, /versionCode 220001/)
  assert.match(read('android/app/src/main/res/values/styles.xml'), /@drawable\/accupro_launch/)
  const image = readFileSync(new URL('../android/app/src/main/res/drawable-nodpi/accupro_launch.png', import.meta.url))
  assert.equal(image.readUInt32BE(16), 841)
  assert.equal(image.readUInt32BE(20), 1870)
  for (const density of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
    for (const name of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
      const original = readFileSync(new URL(`../src-tauri/icons/android/mipmap-${density}/${name}`, import.meta.url))
      const current = readFileSync(new URL(`../android/app/src/main/res/mipmap-${density}/${name}`, import.meta.url))
      assert.deepEqual(current, original)
    }
  }
  const workflow = read('.github/workflows/build-apk.yml')
  assert.match(workflow, /branches: \[main\]/)
  assert.match(workflow, /draft: true/)
  assert.match(workflow, /gradle\/actions\/setup-gradle@v4/)
  assert.match(workflow, /for attempt in 1 2 3/)
  assert.match(workflow, /status code 429\|Too Many Requests/)
  assert.ok(workflow.indexOf('Create draft release after successful signed APK') > workflow.indexOf('actions/upload-artifact@v4'))
})
