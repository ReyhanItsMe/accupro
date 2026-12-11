import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const textExtensions = new Set(['.js', '.jsx'])
function sourceFiles(directory) {
  return readdirSync(new URL(`../${directory}`, import.meta.url), { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return textExtensions.has(path.slice(path.lastIndexOf('.'))) ? [path] : []
  })
}

test('app-owned confirmations never call browser-native alert, confirm, or prompt', () => {
  for (const path of sourceFiles('src')) {
    assert.doesNotMatch(read(path), /window\s*\.\s*(?:alert|confirm|prompt)\s*\(/, `${path} invokes a native browser dialog`)
  }

  const pages = [
    'src/pages/tools/InventoryPage.jsx',
    'src/pages/tools/TaxPage.jsx',
    'src/pages/tools/PayrollPage.jsx',
    'src/pages/tools/FixedAssetsPage.jsx',
    'src/pages/tools/BankingPage.jsx',
    'src/pages/journal/PeriodClosePage.jsx',
    'src/pages/journal/AdjustmentPage.jsx',
    'src/pages/settings/FiscalPage.jsx',
  ]
  for (const path of pages) assert.match(read(path), /useConfirmDialog|requestConfirmation/, `${path} must use the branded confirmation UI`)
  assert.match(read('src/hooks/useConfirmDialog.jsx'), /<ConfirmDialog/)
  assert.match(read('src/components/atoms/ConfirmDialog.jsx'), /<Overlay/)
})

test('date, month, time, select, checkbox and switch controls are branded app components', () => {
  const input = read('src/components/atoms/Input.jsx')
  assert.match(input, /type === 'date'[\s\S]*DateField/)
  assert.match(input, /type === 'month'[\s\S]*MonthField/)
  assert.match(input, /type === 'time'[\s\S]*TimeField/)
  for (const name of ['DateField', 'MonthField', 'TimeField']) assert.match(read(`src/components/atoms/${name}.jsx`), /<Overlay/)
  assert.match(read('src/components/atoms/Select.jsx'), /<Overlay/)

  const files = sourceFiles('src')
  const nativePicker = /<input\b[^>]*\btype\s*=\s*(["'])(?:date|month|time|week|datetime-local)\1/
  for (const path of files) {
    assert.doesNotMatch(read(path), nativePicker, `${path} renders a platform date/time picker directly`)
    assert.doesNotMatch(read(path), /<select\b/, `${path} renders a native select directly`)
  }
  for (const path of sourceFiles('src/pages')) {
    assert.doesNotMatch(read(path), /<input\b[^>]*\btype\s*=\s*(["'])checkbox\1/, `${path} renders an unskinned checkbox`)
  }
  assert.match(read('src/components/atoms/Checkbox.jsx'), /sr-only[\s\S]*peer-checked/)
  assert.match(read('src/components/atoms/Switch.jsx'), /role="switch"[\s\S]*sr-only[\s\S]*peer-checked/)
  assert.match(read('src/pages/settings/BusinessPage.jsx'), /<Switch/)
})

test('required form fields use app validation instead of browser-native validation bubbles', () => {
  for (const path of sourceFiles('src')) {
    const content = read(path)
    for (const match of content.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/g)) {
      if (/\brequired\b/.test(match[2])) assert.match(match[1], /\bnoValidate\b/, `${path} has required fields without custom validation`)
    }
  }
})

test('file selection is app-branded while the actual file chooser stays OS-controlled', () => {
  const legacy = read('src/pages/license/LegacyMigrationGate.jsx')
  const picker = read('src/components/atoms/FilePicker.jsx')
  assert.match(legacy, /<FilePicker/)
  assert.doesNotMatch(legacy, /<input\b[^>]*type="file"/)
  assert.match(picker, /<button/)
  assert.match(picker, /type="file"[\s\S]*sr-only/)
})

test('signed APK and all release files stay attached to one draft release on version-tag builds', () => {
  const workflow = read('.github/workflows/build.yml')
  assert.match(workflow, /- name: Sign Android APK[\s\S]*?- uses: actions\/upload-artifact@v4/)
  assert.match(workflow, /draft-release:[\s\S]*?if: startsWith\(github\.ref, 'refs\/tags\/v'\)[\s\S]*?needs: \[android, desktop-windows, desktop-linux, source-archives\]/)
  assert.match(workflow, /- name: Create or update draft release\s+uses: softprops\/action-gh-release@v2/)
  assert.match(workflow, /draft: true/)
  for (const pattern of ['*.apk', '*.exe', '*.AppImage', '*.deb', '*.zip', '*.7z']) {
    assert.ok(workflow.includes(`dist-release/${pattern}`), `release should include ${pattern}`)
  }
  assert.match(workflow, /fail_on_unmatched_files: true/)
  assert.ok(workflow.indexOf('Sign Android APK') < workflow.indexOf('draft-release:'))
})

test('source ZIP and 7z come from one git tree and exclude local secrets', () => {
  const workflow = read('.github/workflows/build.yml')
  assert.match(workflow, /git archive --format=tar --prefix=accupro\//)
  assert.ok(workflow.includes(":(exclude).env.termux"))
  assert.ok(workflow.includes(":(exclude)dev.sh"))
  assert.match(workflow, /7z a -tzip/)
  assert.match(workflow, /7z a -t7z/)
})
