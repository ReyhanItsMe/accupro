// Applied after `tauri android init`; gen/android stays out of the source archive.
// Keep the generated TauriActivity hooks, and insert only the Android system-bar handling.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, copyFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const MARKER = 'applyAccuProSystemBars()'
const IMPORTS = [
  'android.graphics.Color',
  'android.graphics.drawable.GradientDrawable',
  'android.os.Build',
  'android.os.Bundle',
  'android.view.View',
  'androidx.core.view.ViewCompat',
  'androidx.core.view.WindowCompat',
  'androidx.core.view.WindowInsetsCompat',
  'androidx.core.view.WindowInsetsControllerCompat',
]

export function patchActivity(input) {
  if (input.includes('private fun applyAccuProSystemBars()')) return input
  if (!/class MainActivity\s*:\s*TauriActivity\(\)\s*\{/.test(input)) {
    throw new Error('Template Tauri berubah: kelas MainActivity tidak dikenali.')
  }
  if (!/^package [a-zA-Z][\w.]*$/m.test(input)) {
    throw new Error('Template Tauri berubah: package MainActivity tidak dikenali.')
  }
  let source = input.replace(/^(package [^\n]+)$/m, (line) => {
    const missing = IMPORTS.filter((name) => !input.includes(`import ${name}\n`))
    return `${line}\n${missing.map((name) => `import ${name}`).join('\n')}`
  })
  const start = source.indexOf('class MainActivity')
  const end = source.lastIndexOf('}')
  if (end <= start || source.slice(end + 1).trim()) throw new Error('Template Tauri berubah: akhir MainActivity tidak dikenali.')

  const onCreate = /override fun onCreate\(savedInstanceState: Bundle\?\)\s*\{/g
  onCreate.lastIndex = start
  const match = onCreate.exec(source)
  if (match) {
    const opening = match.index + match[0].length - 1
    let level = 0
    let closing = -1
    for (let i = opening; i < end; i += 1) {
      if (source[i] === '{') level += 1
      else if (source[i] === '}') {
        level -= 1
        if (level === 0) { closing = i; break }
      }
    }
    if (closing < 0 || !source.slice(opening, closing).includes('super.onCreate(savedInstanceState)')) {
      throw new Error('Template Tauri berubah: onCreate/super.onCreate tidak dikenali.')
    }
    source = `${source.slice(0, closing)}    ${MARKER}\n  ${source.slice(closing)}`
  } else {
    source = `${source.slice(0, end)}  override fun onCreate(savedInstanceState: Bundle?) {\n    super.onCreate(savedInstanceState)\n    ${MARKER}\n  }\n\n${source.slice(end)}`
  }

  const method = `
  // AccuPro: native root owns the system insets; CSS env() is disabled on Android.
  // This keeps status icons/clock and OS Back/Home/Recents outside the WebView UI.
  private fun applyAccuProSystemBars() {
    WindowCompat.setDecorFitsSystemWindows(window, false)
    val root = findViewById<View>(android.R.id.content)
    val navigationColor = Color.rgb(137, 142, 151)
    root.background = GradientDrawable(
      GradientDrawable.Orientation.TOP_BOTTOM,
      intArrayOf(Color.WHITE, navigationColor)
    )
    window.statusBarColor = Color.WHITE
    window.navigationBarColor = navigationColor
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) window.isNavigationBarContrastEnforced = false
    val controller = WindowInsetsControllerCompat(window, window.decorView)
    controller.isAppearanceLightStatusBars = true
    controller.isAppearanceLightNavigationBars = false

    ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
      val bars = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
      )
      view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
      insets
    }
    ViewCompat.requestApplyInsets(root)
  }
`
  return `${source.slice(0, source.lastIndexOf('}'))}${method}${source.slice(source.lastIndexOf('}'))}`
}

export function patchManifest(input) {
  const start = input.match(/<manifest\b[^>]*>/)
  if (!start) throw new Error('Template Tauri berubah: AndroidManifest.xml tidak valid.')
  let output = input
  if (!output.includes('android.permission.USE_BIOMETRIC')) {
    output = output.replace(start[0], `${start[0]}\n  <uses-permission android:name="android.permission.USE_BIOMETRIC" />`)
  }
  // Never let Android auto-backup device-bound wrapped keys without their Keystore key.
  if (/android:allowBackup="[^"]*"/.test(output)) {
    output = output.replace(/android:allowBackup="[^"]*"/, 'android:allowBackup="false"')
  } else {
    output = output.replace(/<application\b/, '<application android:allowBackup="false"')
  }
  return output
}

function findActivity(directory) {
  if (!existsSync(directory)) throw new Error(`Jalankan 'npm run tauri -- android init --ci' dulu: ${directory}`)
  const matches = []
  const visit = (path) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const item = join(path, entry.name)
      if (entry.isDirectory()) visit(item)
      else if (entry.name === 'MainActivity.kt') matches.push(item)
    }
  }
  visit(directory)
  if (matches.length !== 1) throw new Error(`Harus ada tepat satu MainActivity.kt (ditemukan ${matches.length}).`)
  return matches[0]
}

export function prepareAndroid(root) {
  const android = join(root, 'src-tauri/gen/android')
  const activity = findActivity(join(android, 'app/src/main/java'))
  const before = readFileSync(activity, 'utf8')
  const after = patchActivity(before)
  if (before !== after) writeFileSync(activity, after)
  const appPackage = after.match(/^package ([A-Za-z][\w.]*)$/m)?.[1]
  if (!appPackage) throw new Error('Package Android tidak ditemukan di MainActivity.')
  const keyHelper = readFileSync(new URL('./AccuProDbKey.kt', import.meta.url), 'utf8')
    .replace(/^package [^\n]+/m, `package ${appPackage}`)
  writeFileSync(join(activity.slice(0, activity.lastIndexOf('/')), 'AccuProDbKey.kt'), keyHelper)
  const manifest = join(android, 'app/src/main/AndroidManifest.xml')
  const originalManifest = readFileSync(manifest, 'utf8')
  const newManifest = patchManifest(originalManifest)
  if (originalManifest !== newManifest) writeFileSync(manifest, newManifest)

  // Tauri icon generates launcher assets in src-tauri/icons/android; explicitly
  // copy them after every init so regenerated APKs use the current AccuPro icon.
  const iconDir = join(root, 'src-tauri/icons/android')
  const resources = join(android, 'app/src/main/res')
  let count = 0
  for (const dir of readdirSync(iconDir, { withFileTypes: true })) {
    if (!dir.isDirectory() || !dir.name.startsWith('mipmap-')) continue
    const destination = join(resources, dir.name)
    mkdirSync(destination, { recursive: true })
    for (const icon of readdirSync(join(iconDir, dir.name))) {
      if (!icon.endsWith('.png')) continue
      copyFileSync(join(iconDir, dir.name, icon), join(destination, icon))
      count += 1
    }
  }
  if (count === 0) throw new Error('Ikon Android AccuPro tidak ditemukan.')
  return { activity, icons: count, changed: before !== after }
}

if (process.argv[1] && import.meta.url === new URL(`file://${resolve(process.argv[1])}`).href) {
  const root = fileURLToPath(new URL('..', import.meta.url))
  const result = prepareAndroid(root)
  console.log(`Android siap: ${result.activity}; ${result.icons} ikon; patch ${result.changed ? 'ditambahkan' : 'sudah ada'}.`)
}
